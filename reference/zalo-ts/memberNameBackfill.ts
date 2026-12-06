/**
 * memberNameBackfill.ts — pure: bù tên thành viên nhóm Zalo từ dữ liệu ĐÃ CÓ (Z07).
 *
 * DB thật: 58% dòng `page_group_member` không tên ⇒ tin nhóm hiện UID. Nguồn miễn phí,
 * 0 lời gọi Zalo: (1) contact cùng UID đã có tên, (2) cùng UID ở nhóm khác đã có tên,
 * (3) `dName` người gửi trong tin nhóm (trước đây chỉ nằm trong cache RAM renderer).
 * Chỉ điền ô đang RỖNG — không đè tên đã biết. Khoá theo UID + owner ⇒ đúng người.
 */
export const ZALO_LOCAL_ENRICH_FLAG = 'zalo_local_enrich';

const MAX_NAME = 100;

export interface GroupSenderName {
  groupId: string;
  memberId: string;
  name: string;
}

/** Tên người gửi tin nhóm từ event `message` của zca-js (`type` 1 = nhóm). */
export function groupSenderName(evt: any): GroupSenderName | null {
  if (!evt || Number(evt.type) !== 1 || evt.isSelf) return null;
  const d = evt.data || {};
  const groupId = String(evt.threadId || d.idTo || '').trim();
  const memberId = String(d.uidFrom || '').trim();
  const name = String(d.dName || '').trim().slice(0, MAX_NAME);
  if (!groupId || !memberId || !name || name === memberId || memberId === '0') return null;
  return { groupId, memberId, name };
}

/** Upsert: thêm thành viên mới biết qua tin nhắn, hoặc điền tên khi đang rỗng. 5 tham số. */
export const FILL_SENDER_NAME_SQL = `INSERT INTO page_group_member
    (owner_zalo_id, group_id, member_id, display_name, avatar, role, username, updated_at)
  VALUES (?, ?, ?, ?, '', 0, '', ?)
  ON CONFLICT(owner_zalo_id, group_id, member_id) DO UPDATE SET
    display_name = CASE WHEN COALESCE(page_group_member.display_name, '') = '' THEN excluded.display_name ELSE page_group_member.display_name END`;

const CONTACT_NAME = `SELECT c.display_name FROM contacts c
      WHERE c.owner_zalo_id = page_group_member.owner_zalo_id AND c.contact_id = page_group_member.member_id
        AND COALESCE(c.display_name, '') <> '' AND c.display_name <> c.contact_id
        AND COALESCE(c.contact_type, 'user') <> 'group'
      LIMIT 1`;

/** Nguồn (1): contact cùng UID. 1 tham số (owner). */
export const BACKFILL_FROM_CONTACTS_SQL = `UPDATE page_group_member
  SET display_name = (${CONTACT_NAME})
  WHERE owner_zalo_id = ? AND COALESCE(display_name, '') = '' AND EXISTS (${CONTACT_NAME})`;

const OTHER_GROUP_NAME = `SELECT o.display_name FROM page_group_member o
      WHERE o.owner_zalo_id = page_group_member.owner_zalo_id AND o.member_id = page_group_member.member_id
        AND COALESCE(o.display_name, '') <> '' AND o.display_name <> o.member_id
      ORDER BY o.updated_at DESC LIMIT 1`;

/** Nguồn (2): cùng UID ở nhóm khác. 1 tham số (owner). */
export const BACKFILL_FROM_OTHER_GROUPS_SQL = `UPDATE page_group_member
  SET display_name = (${OTHER_GROUP_NAME})
  WHERE owner_zalo_id = ? AND COALESCE(display_name, '') = '' AND EXISTS (${OTHER_GROUP_NAME})`;

/** Đếm để đo metric trước/sau (% thành viên có tên). 1 tham số (owner). */
export const COUNT_MEMBER_NAMES_SQL = `SELECT COUNT(*) AS total,
    SUM(CASE WHEN COALESCE(display_name, '') <> '' THEN 1 ELSE 0 END) AS named
  FROM page_group_member WHERE owner_zalo_id = ?`;

export function namedPercent(row: { total?: number; named?: number } | null | undefined): number {
  const total = Number(row?.total) || 0;
  if (!total) return 0;
  return Math.round((1000 * (Number(row?.named) || 0)) / total) / 10;
}

export interface MemberNameBackfillIo {
  /** Chạy 1 UPDATE, trả số hàng đổi (`changes`). */
  runChanges(sql: string, params: any[]): number;
  /** `COUNT_MEMBER_NAMES_SQL` cho owner. */
  countNames(ownerZaloId: string): { total?: number; named?: number } | null | undefined;
}

/**
 * Chạy 2 nguồn bù tên rồi suy số tên trước/sau từ `changes` — không đếm 2 lần cả phân vùng.
 * Mỗi UPDATE chỉ đổi ô RỖNG sang tên KHÔNG rỗng (WHERE và EXISTS dùng cùng điều kiện), nên
 * namedAfter = namedBefore + changes và `total` không đổi. Không có thay đổi ⇒ không COUNT
 * (trả 0/0/0: nơi gọi chỉ log khi namedAfter > namedBefore).
 */
export function runMemberNameBackfill(
  ownerZaloId: string,
  io: MemberNameBackfillIo,
): { total: number; namedBefore: number; namedAfter: number } {
  const changes = io.runChanges(BACKFILL_FROM_CONTACTS_SQL, [ownerZaloId]) + io.runChanges(BACKFILL_FROM_OTHER_GROUPS_SQL, [ownerZaloId]);
  if (changes <= 0) return { total: 0, namedBefore: 0, namedAfter: 0 };
  const after = io.countNames(ownerZaloId);
  const total = Number(after?.total) || 0;
  const namedAfter = Number(after?.named) || 0;
  return { total, namedBefore: Math.max(0, namedAfter - changes), namedAfter };
}
