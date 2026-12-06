/**
 * profileRefreshPolicy.ts — pure: làm mới hồ sơ Zalo cá nhân theo lô, CÓ NGÂN SÁCH (Z08).
 *
 * DB thật: gender 3,4% / birthday 1,5% dù 70% contact là bạn bè — bước batch getUserInfo
 * lúc init không bao giờ chạy (bảng friends đã có dữ liệu từ login đầu). Đây là FR DUY NHẤT
 * tạo lời gọi Zalo mới (chỉ ĐỌC `getUserInfo`, lệnh Zalo Web vẫn gọi khi xem hồ sơ).
 * Chống ban: lô 40, ≥90s/lô + jitter, ≤5 lô/lượt, 1 lượt/6h (≤800 hồ sơ/ngày/account),
 * lỗi rate-limit ⇒ dừng 7 ngày. Mọi số ở đây, có test khoá.
 */
import { extractUserProfile } from '../../utils/profileUtils';
import { isAutoZaloUsername } from '../crm/uid/uidProfileView';

export const ZALO_PROFILE_REFRESH_FLAG = 'zalo_profile_refresh';

export const PROFILE_BATCH_SIZE = 40;
export const PROFILE_MAX_BATCHES_PER_RUN = 5;
export const PROFILE_BATCH_GAP_MS = 90_000;
export const PROFILE_BATCH_JITTER_MS = 30_000;
export const PROFILE_RUN_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const PROFILE_FIRST_RUN_DELAY_MS = 10 * 60 * 1000;
export const PROFILE_STALE_MS = 30 * 24 * 60 * 60 * 1000;
export const PROFILE_RATE_LIMIT_PAUSE_MS = 7 * 24 * 60 * 60 * 1000;
export const PROFILE_BIO_MAX = 200;

export interface ProfileCandidate {
  contact_id: string;
  profile_synced_at?: number | null;
  gender?: number | null;
  birthday?: string | null;
  last_message_time?: number | null;
}

/** Chọn contact đến hạn: chưa đồng bộ bao giờ → thiếu gender/birthday → cũ nhất; ưu tiên người vừa nhắn. */
export function selectDueContacts(rows: ProfileCandidate[], now: number, limit = PROFILE_BATCH_SIZE * PROFILE_MAX_BATCHES_PER_RUN): string[] {
  const due = (rows || []).filter((r) => {
    const id = String(r?.contact_id || '');
    if (!/^\d{5,}$/.test(id)) return false;
    const synced = Number(r.profile_synced_at) || 0;
    return !synced || now - synced >= PROFILE_STALE_MS;
  });
  const rank = (r: ProfileCandidate) => {
    if (!Number(r.profile_synced_at)) return 0;
    if (r.gender === null || r.gender === undefined || !r.birthday) return 1;
    return 2;
  };
  due.sort((a, b) => rank(a) - rank(b)
    || (Number(b.last_message_time) || 0) - (Number(a.last_message_time) || 0)
    || (Number(a.profile_synced_at) || 0) - (Number(b.profile_synced_at) || 0));
  return due.slice(0, Math.max(0, limit)).map((r) => String(r.contact_id));
}

export function chunk<T>(arr: T[], size = PROFILE_BATCH_SIZE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out.slice(0, PROFILE_MAX_BATCHES_PER_RUN);
}

export function batchGapMs(rand: () => number = Math.random): number {
  return PROFILE_BATCH_GAP_MS + Math.floor(Math.max(0, Math.min(1, rand())) * PROFILE_BATCH_JITTER_MS);
}

export interface ProfileUpdate {
  gender: number | null;
  birthday: string | null;
  bio: string;
  username: string;
  isBusiness: number;
  displayName: string;
  avatar: string;
}

/** Map `User` của zca-js (`models/User.d.ts`) → cột contacts. Không bao giờ ném lỗi. */
export function mapUserToProfileUpdate(user: any): ProfileUpdate | null {
  if (!user || typeof user !== 'object') return null;
  const base = extractUserProfile(user);
  const bio = String(user.status || '').replace(/\s+/g, ' ').trim().slice(0, PROFILE_BIO_MAX);
  const rawUsername = String(user.username || '').trim().slice(0, 64);
  const username = isAutoZaloUsername(rawUsername) ? '' : rawUsername;
  const pkg = user.bizPkg;
  const isBusiness = pkg && typeof pkg === 'object' && Number(pkg.pkgId) > 0 ? 1 : 0;
  return { gender: base.gender, birthday: base.birthday, bio, username, isBusiness, displayName: base.displayName, avatar: base.avatar };
}

/** Lấy profile của 1 UID trong response `getUserInfo` (key `uid` hoặc `uid_0`). */
export function profileFor(response: any, uid: string): any | null {
  const map = response?.changed_profiles || {};
  return map[uid] || map[`${uid}_0`] || null;
}

export interface RefreshState {
  pausedUntil: number;
  lastRunAt: number;
}

export function parseRefreshState(raw: unknown): RefreshState {
  try {
    const o = typeof raw === 'string' && raw ? JSON.parse(raw) : raw;
    return { pausedUntil: Number((o as any)?.pausedUntil) || 0, lastRunAt: Number((o as any)?.lastRunAt) || 0 };
  } catch {
    return { pausedUntil: 0, lastRunAt: 0 };
  }
}

/** Được chạy lượt mới không (tôn trọng pause rate-limit + khoảng 6h). */
export function canRun(state: RefreshState, now: number): boolean {
  if (state.pausedUntil > now) return false;
  return !state.lastRunAt || now - state.lastRunAt >= PROFILE_RUN_INTERVAL_MS - 60_000;
}

/** SQL áp hồ sơ: gender/birthday CHỈ điền khi đang trống (Boss sửa tay thắng). 8 tham số. */
export const APPLY_PROFILE_SQL = `UPDATE contacts SET
    gender = CASE WHEN gender IS NULL THEN ? ELSE gender END,
    birthday = CASE WHEN COALESCE(birthday, '') = '' THEN ? ELSE birthday END,
    zalo_bio = ?, zalo_username = ?, zalo_is_business = ?, profile_synced_at = ?
  WHERE owner_zalo_id = ? AND contact_id = ?`;

/** Đánh dấu đã thử (Zalo không trả hồ sơ) để không lặp lại mỗi lượt. 3 tham số. */
export const MARK_SYNCED_SQL = `UPDATE contacts SET profile_synced_at = ? WHERE owner_zalo_id = ? AND contact_id = ?`;

/** Ứng viên: contact user kênh zalo của 1 account. 1 tham số (owner). */
export const SELECT_CANDIDATES_SQL = `SELECT contact_id, profile_synced_at, gender, birthday, last_message_time
  FROM contacts
  WHERE owner_zalo_id = ? AND COALESCE(channel, 'zalo') = 'zalo' AND COALESCE(contact_type, 'user') <> 'group'
    AND contact_id IS NOT NULL AND contact_id <> ''`;
