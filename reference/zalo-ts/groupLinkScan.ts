/**
 * Quét thành viên nhóm Zalo qua link mời (`getGroupLinkInfo`, phân trang `mpage`) — phần thuần, test được.
 *
 * Bối cảnh: `getGroupInfo` với nhóm lớn/ẩn danh sách chỉ trả admin (DB live: 49/62 nhóm >100 TV lưu <50%),
 * còn `getGroupLinkInfo` là API duy nhất của zca-js 2.1.2 liệt kê thành viên có phân trang và CHỈ ĐỌC
 * (không tham gia nhóm). Module này gom: chuẩn hoá link, parse từng trang, dựng dòng `page_group_member`,
 * quyết định trang kế (có trần), và phân loại kết quả Join để UI không báo "thành công" khi IPC thất bại.
 */

export const GROUP_LINK_SCAN_MAX_PAGES = 100;
export const GROUP_LINK_SCAN_MAX_MEMBERS = 5000;
export const GROUP_LINK_SCAN_PAGE_DELAY_MS = 300;

const GROUP_LINK_RE = /^(?:https?:\/\/)?(?:www\.)?zalo\.me\/g\/([A-Za-z0-9_-]+)/i;

/** `zalo.me/g/<mã>` (có/không https, có query) ⇒ `https://zalo.me/g/<mã>`; không phải link nhóm ⇒ ''. */
export function normalizeGroupLinkInput(input: unknown): string {
    const s = String(input ?? '').trim();
    const m = GROUP_LINK_RE.exec(s);
    return m ? `https://zalo.me/g/${m[1]}` : '';
}

export interface LinkPageMember { id: string; displayName: string; avatar: string }
export interface LinkPageParsed {
    groupId: string; name: string; avatar: string; creatorId: string; adminIds: string[];
    members: LinkPageMember[]; hasMore: boolean; totalMember: number;
    /** `setting.lockViewMember=1`: nhóm ẩn danh sách — Zalo chỉ trả admin cho người không phải admin (cả getGroupInfo lẫn link). */
    memberListHidden: boolean;
}

const stripSuffix = (v: unknown): string => String(v ?? '').replace(/_0$/, '').trim();
const isUid = (s: string): boolean => /^\d+$/.test(s);

export function parseGroupLinkPage(data: unknown): LinkPageParsed | null {
    const d = (data && typeof data === 'object' ? data : null) as Record<string, any> | null;
    const groupId = stripSuffix(d?.groupId);
    if (!d || !groupId) return null;
    const members: LinkPageMember[] = [];
    for (const raw of Array.isArray(d.currentMems) ? d.currentMems : []) {
        const id = stripSuffix(raw?.id);
        if (!isUid(id)) continue;
        members.push({ id, displayName: String(raw?.dName || raw?.zaloName || ''), avatar: String(raw?.avatar || raw?.avatar_25 || '') });
    }
    return {
        groupId,
        name: String(d.name || groupId),
        avatar: String(d.fullAvt || d.avt || ''),
        creatorId: stripSuffix(d.creatorId),
        adminIds: (Array.isArray(d.adminIds) ? d.adminIds : []).map(stripSuffix).filter(isUid),
        members,
        hasMore: Number(d.hasMoreMember) === 1,
        totalMember: Math.max(0, Number(d.totalMember) || 0),
        memberListHidden: Number(d.setting?.lockViewMember) === 1,
    };
}

export interface LinkMemberRow { memberId: string; displayName: string; avatar: string; role: number }

/** Vai trò: trưởng nhóm 2, phó 1, còn lại 0. Bỏ trùng theo id (giữ lần đầu). */
export function buildLinkMembers(members: readonly LinkPageMember[], creatorId: string, adminIds: readonly string[]): LinkMemberRow[] {
    const admins = new Set(adminIds);
    const seen = new Set<string>();
    const out: LinkMemberRow[] = [];
    for (const m of members) {
        if (!isUid(m.id) || seen.has(m.id)) continue;
        seen.add(m.id);
        out.push({ memberId: m.id, displayName: m.displayName, avatar: m.avatar, role: m.id === creatorId ? 2 : admins.has(m.id) ? 1 : 0 });
    }
    return out;
}

/**
 * Đọc response `members[]` của API quét ngoài (kiểu `ScanGroupResult` trong backendService) thành dòng thành viên.
 * Chỉ để khoá hợp đồng bằng dữ liệu giả; KHÔNG gọi mạng, không nối vào UI (Invariant 39).
 */
export function parseExternalScanMembers(res: unknown, creatorId = '', adminIds: readonly string[] = []): LinkMemberRow[] {
    const list = (res && typeof res === 'object' && Array.isArray((res as any).members)) ? (res as any).members : [];
    const members: LinkPageMember[] = [];
    for (const m of list) {
        const id = stripSuffix(m?.userId ?? m?.id);
        if (!isUid(id)) continue;
        members.push({ id, displayName: String(m?.displayName || m?.zaloName || ''), avatar: String(m?.avatar || '') });
    }
    return buildLinkMembers(members, stripSuffix(creatorId), adminIds.map(stripSuffix));
}

export type ScanStopReason = 'more' | 'done' | 'complete' | 'max_pages' | 'max_members' | 'stalled';

export interface ScanPlanInput {
    /** Trang vừa quét (1-based). */
    page: number;
    /** Tổng thành viên duy nhất đã gom. */
    collected: number;
    hasMore: boolean;
    totalMember: number;
    /** Số thành viên MỚI trang này thêm vào; bỏ qua = không kiểm. */
    addedThisPage?: number;
}

/** Có sang trang kế không. Trần trang/thành viên + dừng khi đủ `totalMember` hay trang không thêm gì mới. */
export function planNextPage(i: ScanPlanInput): { next: boolean; reason: ScanStopReason } {
    if (!i.hasMore) return { next: false, reason: 'done' };
    if (i.totalMember > 0 && i.collected >= i.totalMember) return { next: false, reason: 'complete' };
    if (i.collected >= GROUP_LINK_SCAN_MAX_MEMBERS) return { next: false, reason: 'max_members' };
    if (i.page >= GROUP_LINK_SCAN_MAX_PAGES) return { next: false, reason: 'max_pages' };
    if (i.addedThisPage !== undefined && i.addedThisPage <= 0) return { next: false, reason: 'stalled' };
    return { next: true, reason: 'more' };
}

/**
 * Ghi chú kết quả cho UI: thiếu người vì nhóm ẩn danh sách (thực tế nhóm 903 người chỉ trả 6) nói thẳng,
 * còn lại nêu lý do dừng; đủ người thì rỗng.
 */
export function scanResultNote(i: { reason: ScanStopReason; collected: number; totalMember: number; memberListHidden: boolean }): string {
    const short = i.totalMember > 0 && i.collected < i.totalMember;
    if (short && i.memberListHidden) {
        return `Nhóm ẩn danh sách thành viên (chỉ admin xem được) nên Zalo chỉ trả ${i.collected}/${i.totalMember} người: admin và người đã nhắn. Cần admin tắt ẩn danh sách hoặc cấp quyền phó nhóm.`;
    }
    const stop = scanStopNote(i.reason, i.collected, i.totalMember);
    if (stop) return stop;
    return short ? `Zalo chỉ trả ${i.collected}/${i.totalMember} người cho tài khoản này.` : '';
}

export function scanStopNote(reason: ScanStopReason, collected: number, totalMember: number): string {
    switch (reason) {
        case 'max_pages': return `Dừng ở trần ${GROUP_LINK_SCAN_MAX_PAGES} trang (${collected}${totalMember ? `/${totalMember}` : ''} thành viên).`;
        case 'max_members': return `Dừng ở trần ${GROUP_LINK_SCAN_MAX_MEMBERS} thành viên.`;
        case 'stalled': return `Zalo trả lại trang cũ, dừng ở ${collected}${totalMember ? `/${totalMember}` : ''} thành viên.`;
        default: return '';
    }
}

export type JoinStatus = 'success' | 'already' | 'pending' | 'full' | 'error';

/**
 * Phân loại kết quả `zalo:joinGroupLink`. Lỗi cũ: wrap IPC trả `{success:false,error}` không mã ⇒ UI rơi vào
 * nhánh "thành công". Quy tắc: không `success` ⇒ không bao giờ là success.
 */
export function classifyJoinResult(res: unknown): { status: JoinStatus; message: string } {
    const r = (res && typeof res === 'object' ? res : null) as Record<string, any> | null;
    if (!r) return { status: 'error', message: 'Không nhận được phản hồi từ Zalo.' };
    const resp = (r.response && typeof r.response === 'object' ? r.response : {}) as Record<string, any>;
    const codeRaw = r.errorCode ?? r.error_code ?? resp.errorCode ?? resp.error_code ?? resp.error;
    const code = typeof codeRaw === 'number' ? codeRaw : Number.isFinite(Number(codeRaw)) && codeRaw !== '' && codeRaw != null ? Number(codeRaw) : null;
    const text = String(resp.msg || resp.message || r.error || '');
    if (resp.pendingApproval === true || code === 240 || /pending|approval|waiting for approve/i.test(text)) {
        return { status: 'pending', message: 'Nhóm bật chế độ duyệt thành viên. Yêu cầu của bạn đã được gửi, chờ admin duyệt.' };
    }
    if (code === 178 || /already/i.test(text)) return { status: 'already', message: 'Bạn đã là thành viên của nhóm này.' };
    if (code === 172 || /vượt quá số thành viên/i.test(text)) return { status: 'full', message: 'Nhóm đã đủ số thành viên cho phép. Bạn không thể tham gia nhóm này.' };
    if (r.success !== true) return { status: 'error', message: text ? `Không thể tham gia nhóm: ${text}` : `Không thể tham gia nhóm${code != null ? ` (mã ${code})` : ''}.` };
    return { status: 'success', message: 'Đã tham gia nhóm thành công!' };
}

/** `zalo:getGroupLinkDetail` ⇒ link mời khi nhóm đang BẬT link; tắt/thiếu/lỗi ⇒ null. */
export function linkDetailToLink(res: unknown): string | null {
    const r = (res && typeof res === 'object' ? res : null) as Record<string, any> | null;
    if (!r || r.success !== true) return null;
    const d = (r.response && typeof r.response === 'object' ? r.response : null) as Record<string, any> | null;
    if (!d || Number(d.enabled) !== 1) return null;
    const link = normalizeGroupLinkInput(d.link);
    return link || null;
}
