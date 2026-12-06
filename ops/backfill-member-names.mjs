#!/usr/bin/env node
/**
 * backfill-member-names.mjs — P1.5 (đợt 1+2 nâng cấp Zalo tools).
 *
 * Bù tên thành viên nhóm từ dữ liệu ĐÃ CÓ, 0 lời gọi Zalo, SQL thuần.
 * Port từ memberNameBackfill.ts + groupMemberBackfill.ts trong source review
 * (01-review-zalo.md ĐX-5), thích ứng với schema kho thật
 * (~/workspace/tools/repos/2anh-zalo-bot/data/zalo.sqlite).
 *
 * QUAN TRỌNG — schema kho thật khác source gốc:
 *   - Bảng `group_members(account_id, group_id, uid, role, joined_ms,
 *     updated_at_ms)` KHÔNG có cột tên. Tên thành viên nhóm KHÔNG lưu ở đây;
 *     tên resolve qua `users(alias/display_name)` + `messages.sender_name`
 *     khi đọc (vd. zalo_get_group_members join users). Script này KHÔNG tự
 *     thêm cột — nếu muốn lưu tên ngay trong group_members thì cần quyết
 *     riêng (đề xuất: thêm cột display_name, xem báo cáo cuối).
 *   - Vì vậy script bù 3 thứ sau (chỉ điền ô trống / thêm dòng thiếu,
 *     KHÔNG đè tên đã biết, KHÔNG sửa tên đã có):
 *     (1) INSERT `users` mới cho UID chỉ xuất hiện trong tin nhắn
 *         (nguồn 3: sender_name trong tin nhóm/DM — tên hay dùng nhất
 *         của UID đó; alias để trống, is_friend=0).
 *     (2) UPDATE `users.display_name` đang trống bằng sender_name hay
 *         dùng nhất của UID đó (nguồn 3; nguồn 1/2 — contact/nhóm khác —
 *         cùng trỏ về bảng users nên đã bao hàm).
 *     (3) INSERT `group_members` thiếu: cặp (group_id, uid) từng nhắn
 *         trong nhóm nhưng chưa có dòng thành viên (phần SQL của
 *         groupMemberBackfill.ts). Tên của các dòng này resolve qua users.
 *
 * Kèm kiểm tra `thread_type` lệch CHỈ-ĐỌC (zaloThreadTypeRepair.ts):
 * báo số thread có cả 2 loại thread_type, KHÔNG sửa trong lượt này.
 *
 * Cách dùng:
 *   node backfill-member-names.mjs --dry-run [--db <path>]   (mặc định, chỉ đọc)
 *   node backfill-member-names.mjs --apply   [--db <path>]   (ghi thật, 1 transaction)
 * Quy trình bắt buộc trước --apply: backup kho trước (vd.
 *   sqlite3 <db> ".backup hidden_files/zalo.sqlite.bak-<YYYYMMDD-HHMMSS>")
 * và kiểm tra backup > 0 byte. Script --apply KHÔNG tự backup.
 */
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';
import { join } from 'node:path';

const DEFAULT_DB = join(homedir(), 'workspace/tools/repos/2anh-zalo-bot/data/zalo.sqlite');

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const dbIdx = args.indexOf('--db');
const dbPath = dbIdx >= 0 && args[dbIdx + 1] ? args[dbIdx + 1] : DEFAULT_DB;

const db = new DatabaseSync(dbPath, { readOnly: !apply });
db.exec('PRAGMA busy_timeout = 5000');

function one(sql, ...params) {
  return db.prepare(sql).get(...params);
}
function all(sql, ...params) {
  return db.prepare(sql).all(...params);
}

/** Tên hay dùng nhất của mỗi UID trong tin nhắn (nguồn 3). */
const BEST_NAME_SQL = `
  SELECT sender_uid AS uid, sender_name AS name, account_id, ts AS last_ms
  FROM (
    SELECT sender_uid, sender_name, account_id, MAX(timestamp_ms) AS ts,
           ROW_NUMBER() OVER (
             PARTITION BY sender_uid
             ORDER BY COUNT(*) DESC, MAX(timestamp_ms) DESC) AS rn
    FROM messages
    WHERE COALESCE(sender_name, '') <> '' AND sender_name <> sender_uid
    GROUP BY sender_uid, sender_name, account_id
  ) WHERE rn = 1`;

/** (1) UID có tên trong tin nhưng chưa có dòng users. */
function countMissingUsers() {
  return one(`SELECT COUNT(*) AS c FROM (${BEST_NAME_SQL}) AS b
    WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.uid = b.uid)`).c;
}
/** (2) users.display_name trống nhưng có sender_name để bù. */
function countEmptyDisplayNames() {
  return one(`SELECT COUNT(*) AS c FROM users u
    WHERE COALESCE(u.display_name, '') = ''
      AND EXISTS (SELECT 1 FROM (${BEST_NAME_SQL}) b WHERE b.uid = u.uid)`).c;
}
/** (3) Cặp (nhóm, thành viên) từng nhắn nhưng chưa có trong group_members. */
function countMissingMembers() {
  return one(`SELECT COUNT(*) AS c FROM (
      SELECT DISTINCT thread_id AS group_id, sender_uid AS uid, account_id
      FROM messages WHERE thread_type = 1 AND COALESCE(sender_uid, '') <> '')
    WHERE NOT EXISTS (SELECT 1 FROM group_members g
      WHERE g.group_id = group_id AND g.uid = uid)`).c;
}
/** Kiểm tra thread_type lệch (chỉ đọc): thread có cả 2 loại. */
function threadTypeMismatches() {
  return all(`SELECT thread_id, SUM(thread_type = 0) AS n0, SUM(thread_type = 1) AS n1
    FROM messages GROUP BY thread_id HAVING n0 > 0 AND n1 > 0`);
}

const dry = {
  missingUsers: countMissingUsers(),
  emptyDisplayNames: countEmptyDisplayNames(),
  missingMembers: countMissingMembers(),
  mismatches: threadTypeMismatches(),
};
console.log(JSON.stringify({
  mode: apply ? 'apply' : 'dry-run', db: dbPath,
  missing_users_to_insert: dry.missingUsers,
  empty_display_names_to_fill: dry.emptyDisplayNames,
  missing_group_members_to_insert: dry.missingMembers,
  thread_type_mismatched_threads: dry.mismatches.length,
  thread_type_mismatched_messages: dry.mismatches.reduce((s, r) => s + Math.min(r.n0, r.n1), 0),
  mismatched_thread_ids: dry.mismatches.map((r) => r.thread_id),
}, null, 2));

if (!apply) {
  console.log('Dry-run only — no writes. Re-run with --apply (after backup) to write.');
  db.close();
  process.exit(0);
}

const now = Date.now();
const insUser = db.prepare(`INSERT INTO users
  (account_id, uid, alias, display_name, username, phone, avatar_url, gender,
   is_friend, last_message_ms, created_at_ms, updated_at_ms)
  SELECT account_id, uid, '', name, NULL, NULL, NULL, NULL, 0, last_ms, ?, ?
  FROM (${BEST_NAME_SQL}) AS b
  WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.uid = b.uid)`);
const fillName = db.prepare(`UPDATE users SET display_name = (
    SELECT name FROM (${BEST_NAME_SQL}) b WHERE b.uid = users.uid),
    updated_at_ms = ?
  WHERE COALESCE(display_name, '') = ''
    AND EXISTS (SELECT 1 FROM (${BEST_NAME_SQL}) b WHERE b.uid = users.uid)`);
const insMember = db.prepare(`INSERT OR IGNORE INTO group_members
  (account_id, group_id, uid, role, joined_ms, updated_at_ms)
  SELECT account_id, thread_id, sender_uid, 'member',
         MIN(timestamp_ms), ?
  FROM messages WHERE thread_type = 1 AND COALESCE(sender_uid, '') <> ''
  GROUP BY account_id, thread_id, sender_uid`);

let result;
db.exec('BEGIN IMMEDIATE');
try {
  const r1 = insUser.run(now, now);
  const r2 = fillName.run(now);
  const r3 = insMember.run(now);
  result = { users_inserted: r1.changes, display_names_filled: r2.changes, members_inserted: r3.changes };
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  console.error(`APPLY FAILED, rolled back: ${e.message}`);
  db.close();
  process.exit(1);
}
console.log(JSON.stringify({ mode: 'apply', ...result }, null, 2));
db.close();
