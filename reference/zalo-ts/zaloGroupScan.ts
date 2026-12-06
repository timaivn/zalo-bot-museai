/**
 * zaloGroupScan.ts — Pure module xử lý quét đầy đủ thành viên nhóm Zalo (kể cả nhóm Cộng đồng
 * type=2 hoặc nhóm bật lockViewMember=1) thông qua endpoint nội bộ `/api/group/getgi/v2`
 * kết hợp `/api/social/group/members` (`getGroupMembersInfo`).
 *
 * Chạy 100% local trên kết nối `zca-js` của máy Boss, không gửi cookie/imei ra máy chủ ngoài (Invariant 39).
 */

export interface GetGiV2Payload {
    grid: string;
    avatar_size: number;
    member_avatar_size: number;
    mpage: number;
    mcount: number;
    imei: string;
}

export interface ScannedGroupMember {
    userId: string;
    id: string;
    globalId: string;
    displayName: string;
    zaloName: string;
    avatar: string;
    accountStatus: number;
    type: number;
    lastUpdateTime: number;
    role: number;
}

export interface NativeScanGroupResponse {
    success: boolean;
    groupId: string;
    name?: string;
    avatar?: string;
    creatorId?: string;
    adminIds?: string[];
    totalMembers: number;
    members: ScannedGroupMember[];
    error?: string;
}

export const ZALO_GROUP_SCAN_FLAG = 'zalo_group_member_scan';
// [REDACTED 06/12/2026 — B2] Mat khau hardcode trong ban goc da duoc go truoc
// khi dua len GitHub. Dat lai qua bien moi truong ZALO_GROUP_SCAN_PASSWORD
// (hoac co che cau hinh cua app) — khong commit gia tri that.
export const ZALO_GROUP_SCAN_PASSWORD =
  (typeof process !== "undefined" ? process.env?.ZALO_GROUP_SCAN_PASSWORD : undefined) ?? "";
const SESSION_UNLOCK_KEY = 'deplao_zalo_group_scan_unlocked';

let unlockedInMemory = false;

export function verifyGroupScanPassword(input: unknown): boolean {
    if (typeof input !== 'string') return false;
    if (!ZALO_GROUP_SCAN_PASSWORD) return false; // fail-closed: chua cau hinh thi khong mo
    return input.trim() === ZALO_GROUP_SCAN_PASSWORD;
}

/** `useFeatureFlag` khởi tạo `false` rồi mới đọc bất đồng bộ: chỉ xoá unlock khi cờ đang BẬT rồi bị tắt, không xoá ở lần render đầu. */
export function shouldClearScanUnlock(prevFlagOn: boolean | null, flagOn: boolean): boolean {
    return prevFlagOn === true && !flagOn;
}

export function isGroupScanUnlocked(): boolean {
    if (unlockedInMemory) return true;
    try {
        if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1') {
            unlockedInMemory = true;
            return true;
        }
    } catch { /* ignore */ }
    return false;
}

export function setGroupScanUnlocked(unlocked: boolean): void {
    unlockedInMemory = Boolean(unlocked);
    try {
        if (typeof sessionStorage !== 'undefined') {
            if (unlocked) sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
            else sessionStorage.removeItem(SESSION_UNLOCK_KEY);
        }
    } catch { /* ignore */ }
}

export function cleanZaloUid(raw: unknown): string {
    return String(raw ?? '').replace(/_0$/, '').trim();
}

export function isNumericUid(uid: string): boolean {
    return Boolean(uid) && /^\d+$/.test(uid);
}

/** Chuẩn bị tham số cho `GET /api/group/getgi/v2`. */
export function buildGetGiV2Payload(
    groupId: string,
    imei: string,
    mpage = 1,
    mcount = 100,
): GetGiV2Payload {
    const grid = String(groupId ?? '').replace(/^g/i, '').trim();
    const safePage = Number.isFinite(mpage) ? Math.max(1, Math.floor(mpage)) : 1;
    const safeCount = Number.isFinite(mcount) ? Math.max(1, Math.min(500, Math.floor(mcount))) : 100;
    return {
        grid,
        avatar_size: 120,
        member_avatar_size: 120,
        mpage: safePage,
        mcount: safeCount,
        imei: String(imei ?? ''),
    };
}

/** Rút trích danh sách UID duy nhất từ object groupInfo (`memberIds`, `currentMems`, `memVerList`). */
export function extractGroupMemberUids(groupInfo: any): string[] {
    if (!groupInfo || typeof groupInfo !== 'object') return [];
    const out = new Set<string>();

    const addId = (raw: unknown) => {
        const clean = cleanZaloUid(raw);
        if (isNumericUid(clean)) out.add(clean);
    };

    if (Array.isArray(groupInfo.memberIds)) {
        for (const id of groupInfo.memberIds) addId(id);
    }
    if (Array.isArray(groupInfo.currentMems)) {
        for (const m of groupInfo.currentMems) addId(m?.id ?? m?.userId);
    }
    if (Array.isArray(groupInfo.memVerList)) {
        for (const id of groupInfo.memVerList) addId(id);
    } else if (groupInfo.memVerList && typeof groupInfo.memVerList === 'object') {
        for (const id of Object.keys(groupInfo.memVerList)) addId(id);
    }

    return Array.from(out);
}

/**
 * Kiểm tra xem kết quả từ `/api/group/getmg-v2` có bị thiếu danh sách thành viên hay không
 * (điển hình: nhóm Cộng đồng `type = 2` hoặc `setting.lockViewMember = 1` chỉ trả về vài admin
 * trong `memVerList` dù `totalMember` lớn hơn nhiều).
 */
export function needsGetGiV2Enrich(groupInfo: any): boolean {
    if (!groupInfo || typeof groupInfo !== 'object') return false;
    const total = Number(groupInfo.totalMember ?? 0);
    if (total <= 0) return false;
    const extracted = extractGroupMemberUids(groupInfo);
    return extracted.length < total;
}

/** Gộp danh sách `memberIds` đầy đủ lấy từ `/api/group/getgi/v2` vào object `groupInfo`. */
export function mergeGetGiV2IntoGroupInfo(baseInfo: any, giV2Data: any): any {
    if (!giV2Data || typeof giV2Data !== 'object') return baseInfo;
    const base = baseInfo && typeof baseInfo === 'object' ? baseInfo : {};

    const mergedUids = new Set<string>([
        ...extractGroupMemberUids(base),
        ...extractGroupMemberUids(giV2Data),
    ]);
    const memberIds = Array.from(mergedUids);

    const currentMems =
        Array.isArray(base.currentMems) && base.currentMems.length > 0
            ? base.currentMems
            : Array.isArray(giV2Data.currentMems)
              ? giV2Data.currentMems
              : [];

    return {
        ...base,
        ...giV2Data,
        name: base.name || giV2Data.name || base.groupId || giV2Data.groupId || '',
        avt: base.avt || giV2Data.avt || '',
        fullAvt: base.fullAvt || giV2Data.fullAvt || '',
        creatorId: base.creatorId || giV2Data.creatorId || '',
        adminIds:
            Array.isArray(base.adminIds) && base.adminIds.length > 0
                ? base.adminIds
                : Array.isArray(giV2Data.adminIds)
                  ? giV2Data.adminIds
                  : [],
        totalMember: Math.max(Number(base.totalMember ?? 0), Number(giV2Data.totalMember ?? 0), memberIds.length),
        memberIds,
        currentMems,
    };
}

/** Chia danh sách UID thành từng lô (mặc định 200) để gọi `getGroupMembersInfo`. */
export function chunkMemberIds(rawIds: string[], batchSize = 200): string[][] {
    const safeBatch = Math.max(1, Math.min(500, Math.floor(batchSize)));
    const unique: string[] = [];
    const seen = new Set<string>();

    for (const raw of rawIds || []) {
        const uid = cleanZaloUid(raw);
        if (isNumericUid(uid) && !seen.has(uid)) {
            seen.add(uid);
            unique.push(uid);
        }
    }

    const chunks: string[][] = [];
    for (let i = 0; i < unique.length; i += safeBatch) {
        chunks.push(unique.slice(i, i + safeBatch));
    }
    return chunks;
}

// ── Retry chunk `getGroupMembersInfo` khi lỗi tạm thời (fetch failed / rate limit) ──

/** Số lần thử lại tối đa cho 1 chunk lỗi (không tính lần gọi đầu). */
export const MAX_CHUNK_RETRIES = 2;
/** Backoff tăng dần: lỗi lần 1 → chờ 300ms, lần 2 → chờ 900ms. */
export const CHUNK_RETRY_DELAYS_MS = [300, 900] as const;

/**
 * Trả về số ms cần chờ trước khi thử lại chunk thứ `failedAttempts` (số lần đã lỗi, ≥1).
 * Hết cúp (`failedAttempts > MAX_CHUNK_RETRIES`) hoặc tham số sai → `null` (bỏ, không thử nữa).
 */
export function chunkRetryDelayMs(failedAttempts: number): number | null {
    if (!Number.isInteger(failedAttempts) || failedAttempts < 1 || failedAttempts > MAX_CHUNK_RETRIES) return null;
    return CHUNK_RETRY_DELAYS_MS[failedAttempts - 1] ?? null;
}

// ── Chặn lặp quét cùng nhóm (in-flight + cooldown) ──

/** Khoảng nghỉ tối thiểu giữa 2 lượt quét CÙNG một nhóm. */
export const SCAN_COOLDOWN_MS = 3000;

/** Chuẩn hoá groupId làm khoá guard (bỏ khoảng trắng, bỏ tiền tố `g`). */
export function normalizeScanGroupId(raw: unknown): string {
    return String(raw ?? '').replace(/^g/i, '').trim();
}

/** `true` = nhóm vừa quét xong trong `cooldownMs` → bỏ qua lần gọi mới, trả kết quả cũ. */
export function shouldSkipRescan(lastFinishedAt: number, now: number, cooldownMs: number = SCAN_COOLDOWN_MS): boolean {
    if (!Number.isFinite(lastFinishedAt) || lastFinishedAt <= 0) return false;
    if (!Number.isFinite(now) || now < lastFinishedAt) return false;
    return now - lastFinishedAt < cooldownMs;
}

// ── Chọn UID chưa có tên để bổ sung qua getUserInfo ──

/**
 * Lọc danh sách thành viên đã quét, trả về UID của những member chưa có tên
 * (thiếu cả `displayName` lẫn `zaloName`) — dùng để gọi `getUserInfo` bổ sung.
 */
export function pickUnnamedMemberIds(members: Array<{ userId?: string; id?: string; displayName?: string; zaloName?: string }>): string[] {
    if (!Array.isArray(members)) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const m of members) {
        const uid = cleanZaloUid(m?.userId ?? m?.id);
        if (!isNumericUid(uid) || seen.has(uid)) continue;
        if (String(m?.displayName ?? '').trim() || String(m?.zaloName ?? '').trim()) continue;
        seen.add(uid);
        out.push(uid);
    }
    return out;
}

/**
 * Gộp tên/avatar đã có trong DB (`page_group_member`) vào placeholder trước khi enrich.
 * Member đã có tên trong DB → placeholder mang tên đó ⇒ `_fetchGroupMembersComplete`
 * bỏ qua member này, không gọi lại API (chặn vòng lặp quét lại từ đầu mỗi lần sync).
 * Placeholder đã có tên/avatar thì giữ nguyên (ưu tiên dữ liệu tươi hơn từ API).
 */
export function mergeExistingMemberInfo(
    placeholders: Array<{ memberId: string; displayName: string; avatar: string; role: number }>,
    existingRows: Array<{ member_id?: string; display_name?: string; avatar?: string }>,
): Array<{ memberId: string; displayName: string; avatar: string; role: number }> {
    if (!Array.isArray(placeholders)) return [];
    const byId = new Map<string, { displayName: string; avatar: string }>();
    for (const r of Array.isArray(existingRows) ? existingRows : []) {
        const uid = cleanZaloUid(r?.member_id);
        if (isNumericUid(uid)) byId.set(uid, { displayName: String(r?.display_name ?? ''), avatar: String(r?.avatar ?? '') });
    }
    return placeholders.map((p) => {
        const uid = cleanZaloUid(p?.memberId);
        const ex = byId.get(uid);
        if (!ex) return p;
        return {
            ...p,
            displayName: String(p?.displayName ?? '').trim() || ex.displayName,
            avatar: String(p?.avatar ?? '').trim() || ex.avatar,
        };
    });
}

/** Chuẩn hoá danh sách thành viên từ `memberIds` + `profiles` của `getGroupMembersInfo`. */
export function buildScannedGroupMembers(
    memberIds: string[],
    profilesMap: Record<string, any>,
    meta?: { creatorId?: string; adminIds?: string[]; currentMems?: any[] },
): ScannedGroupMember[] {
    const creatorUid = cleanZaloUid(meta?.creatorId);
    const adminSet = new Set<string>();
    for (const a of meta?.adminIds || []) {
        const clean = cleanZaloUid(a);
        if (clean) adminSet.add(clean);
    }

    const currentMemMap = new Map<string, { displayName: string; zaloName: string; avatar: string; accountStatus: number; type: number }>();
    for (const m of meta?.currentMems || []) {
        const uid = cleanZaloUid(m?.id ?? m?.userId);
        if (isNumericUid(uid)) {
            currentMemMap.set(uid, {
                displayName: m?.dName || m?.displayName || m?.zaloName || '',
                zaloName: m?.zaloName || m?.dName || m?.displayName || '',
                avatar: m?.avatar || m?.avatar_25 || '',
                accountStatus: Number(m?.accountStatus ?? 0),
                type: Number(m?.type ?? 0),
            });
        }
    }

    const profiles = profilesMap && typeof profilesMap === 'object' ? profilesMap : {};
    const result: ScannedGroupMember[] = [];
    const seen = new Set<string>();

    for (const rawId of memberIds || []) {
        const uid = cleanZaloUid(rawId);
        if (!isNumericUid(uid) || seen.has(uid)) continue;
        seen.add(uid);

        const p = profiles[uid] ?? profiles[`${uid}_0`] ?? null;
        const fallback = currentMemMap.get(uid);

        let role = 0;
        if (creatorUid && uid === creatorUid) role = 2;
        else if (adminSet.has(uid)) role = 1;

        const displayName = p?.displayName || p?.zaloName || p?.name || fallback?.displayName || '';
        const zaloName = p?.zaloName || p?.displayName || p?.name || fallback?.zaloName || '';
        const avatar = p?.avatar || p?.fullAvt || p?.avt || fallback?.avatar || '';

        result.push({
            userId: uid,
            id: uid,
            globalId: String(p?.globalId ?? ''),
            displayName,
            zaloName,
            avatar,
            accountStatus: Number(p?.accountStatus ?? fallback?.accountStatus ?? 0),
            type: Number(p?.type ?? fallback?.type ?? 0),
            lastUpdateTime: Number(p?.lastUpdateTime ?? 0),
            role,
        });
    }

    return result;
}
