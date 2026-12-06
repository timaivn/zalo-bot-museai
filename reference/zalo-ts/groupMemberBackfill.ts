import { G_EVENT_INSERT_SQL } from '../crm/c360/groupMemberEvents';

const MAX_DISPLAY_NAME = 100;

export interface ExtractedGroupSenderMember {
  groupId: string;
  memberId: string;
  displayName: string;
  source: 'seen_sender';
}

/**
 * Z2: Trích xuất thành viên nhóm từ sự kiện `message` nhóm (`type === 1`, `!isSelf`),
 * kể cả khi `dName` rỗng hoặc trùng `uidFrom` (để đảm bảo cặp `(owner_zalo_id, group_id, member_id)`
 * luôn có mặt trong `page_group_member`, phục vụ làm giàu tên từ `contacts` / nhóm khác về sau).
 */
export function extractGroupSenderMember(evt: any): ExtractedGroupSenderMember | null {
  if (!evt || Number(evt.type) !== 1 || evt.isSelf) return null;
  const d = evt.data || {};
  const groupId = String(evt.threadId || d.idTo || '').trim();
  const memberId = String(d.uidFrom || '').trim();
  if (!groupId || !memberId || memberId === '0') return null;
  const rawName = String(d.dName || '').trim().slice(0, MAX_DISPLAY_NAME);
  const displayName = rawName === memberId ? '' : rawName;
  return {
    groupId,
    memberId,
    displayName,
    source: 'seen_sender',
  };
}

export const UPSERT_GROUP_SENDER_MEMBER_SQL = `INSERT INTO page_group_member
    (owner_zalo_id, group_id, member_id, display_name, avatar, role, username, updated_at)
  VALUES (?, ?, ?, ?, '', 0, '', ?)
  ON CONFLICT(owner_zalo_id, group_id, member_id) DO UPDATE SET
    display_name = CASE
      WHEN COALESCE(page_group_member.display_name, '') = '' AND excluded.display_name <> ''
      THEN excluded.display_name
      ELSE page_group_member.display_name
    END`;

export const BACKFILL_MISSING_GROUP_SENDERS_SQL = `INSERT INTO page_group_member
    (owner_zalo_id, group_id, member_id, display_name, avatar, role, username, updated_at)
  SELECT
    m.owner_zalo_id,
    m.thread_id AS group_id,
    m.sender_id AS member_id,
    COALESCE((
      SELECT u.display_name FROM contacts u
       WHERE u.owner_zalo_id = m.owner_zalo_id
         AND u.contact_id = m.sender_id
         AND COALESCE(u.contact_type, 'user') <> 'group'
         AND COALESCE(u.display_name, '') <> ''
         AND u.display_name <> m.sender_id
       LIMIT 1
    ), '') AS display_name,
    '',
    0,
    '',
    ?
  FROM messages m
  INNER JOIN contacts c
    ON c.owner_zalo_id = m.owner_zalo_id
   AND c.contact_id = m.thread_id
   AND c.contact_type = 'group'
  WHERE m.owner_zalo_id = ?
    AND m.is_sent = 0
    AND COALESCE(m.sender_id, '') <> ''
    AND m.sender_id <> '0'
    AND NOT EXISTS (
      SELECT 1 FROM page_group_member pgm
       WHERE pgm.owner_zalo_id = m.owner_zalo_id
         AND pgm.group_id = m.thread_id
         AND pgm.member_id = m.sender_id
    )
  GROUP BY m.owner_zalo_id, m.thread_id, m.sender_id
  ON CONFLICT(owner_zalo_id, group_id, member_id) DO UPDATE SET
    display_name = CASE
      WHEN COALESCE(page_group_member.display_name, '') = '' AND excluded.display_name <> ''
      THEN excluded.display_name
      ELSE page_group_member.display_name
    END`;

/**
 * Z2 backfill: Điền bù mọi `sender_id` từng nhắn trong nhóm (`messages` + `contacts.contact_type = 'group'`)
 * nhưng chưa có mặt trong `page_group_member` (125 cặp thiếu trên DB thật).
 */
export function backfillMissingGroupSenders(
  db: { run: (sql: string, params?: any[]) => { changes?: number } | void; runChanges?: (sql: string, params?: any[]) => number },
  ownerZaloId: string,
  now: number = Date.now(),
): { insertedOrUpdated: number } {
  if (!ownerZaloId) return { insertedOrUpdated: 0 };
  if (typeof db.runChanges === 'function') {
    const changes = db.runChanges(BACKFILL_MISSING_GROUP_SENDERS_SQL, [now, ownerZaloId]);
    return { insertedOrUpdated: Number(changes) || 0 };
  }
  const r = db.run(BACKFILL_MISSING_GROUP_SENDERS_SQL, [now, ownerZaloId]);
  return { insertedOrUpdated: Number((r as any)?.changes) || 0 };
}

/**
 * Z3: Nhận diện lỗi Zalo báo tài khoản không còn là thành viên nhóm hoặc nhóm đã giải tán / không tồn tại.
 */
export function isNotGroupMemberError(err: unknown): boolean {
  const code = Number((err as any)?.code ?? (err as any)?.error_code ?? NaN);
  if (code === -211 || code === 211 || code === -216 || code === 216) return true;
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return (
    msg.includes('không phải là thành viên') ||
    msg.includes('not a member') ||
    msg.includes('group does not exist') ||
    msg.includes('dispersed') ||
    msg.includes('nhóm không tồn tại') ||
    msg.includes('đã giải tán') ||
    msg.includes('(-211)')
  );
}

/**
 * Z3: Ghi nhận sự kiện `left` vào `group_member_event` khi phát hiện tài khoản đã rời nhóm / nhóm giải tán.
 */
export function recordSelfLeftGroupEvent(
  db: { run: (sql: string, params?: any[]) => any },
  ownerZaloId: string,
  groupId: string,
  now: number = Date.now(),
  detail = 'not_member_or_dispersed',
): void {
  if (!ownerZaloId || !groupId) return;
  db.run(G_EVENT_INSERT_SQL, [
    ownerZaloId,
    groupId,
    ownerZaloId,
    'left',
    detail,
    now,
    'remove',
    '',
    now,
    'not_returned',
  ]);
}
