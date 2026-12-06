/**
 * bin/context-guard.mjs — P3.2 (đợt 3): luật cứng "đọc lịch sử trước khi gửi".
 *
 * Vấn đề: guard hiện tại (guard.mjs) chỉ kiểm tra chủ nhân / nhóm cho
 * phép / nhịp gửi — không biết lần gửi này có dựa trên lịch sử mới nhất
 * của thread hay không. Plan đợt 3 §7/Q12 yêu cầu: bot phải đọc lịch sử
 * của ĐÚNG thread trước khi gửi (tự gửi + gửi tay), log snapshot kèm audit.
 *
 * Module ĐỘC LẬP, chưa wiring vào server.mjs / guard.mjs (coordinator
 * wiring sau — xem wiring spec trong
 * ~/workspace/ideas/zalo-tools-src-review/p32-context-guard.md).
 *
 * Thiết kế:
 * - Mỗi lần parent đọc lịch sử một thread qua adapter, wiring gọi
 *   `recordContextRead(threadId, threadType, { msgCount, latestMsgMs })`
 *   → ghi đè 1 dòng/thread vào bảng `context_reads` (UPSERT).
 * - Trước mỗi lệnh gửi, wiring gọi `assertContextRead(threadId, threadType)`
 *   → throw `guard: context_*` khi chưa đọc / đọc quá cũ / có tin đến mới
 *   sau lần đọc; qua thì trả snapshot để log kèm audit.
 * - Lần đọc được tính khi gọi BẤT KỲ tool đọc lịch sử nào của adapter
 *   (`zalo_reply_context`, `zalo_get_history`, `zalo_get_history_range`,
 *   `zalo_search_history`) — không chỉ reply_context — để tránh chặn nhầm
 *   tin hợp lệ mà parent đã đọc bằng tool khác.
 * - Hạn chế còn lại (ghi rõ, không giấu): parent đọc kho trực tiếp bằng
 *   SQL (không qua adapter) thì KHÔNG được ghi nhận — phải gọi 1 tool đọc
 *   lịch sử qua adapter trước khi gửi (xem báo cáo P3.2 §6).
 *
 * Kho: SQLite của sidecar, cùng đường `STORE_PATH` của store.mjs. Đọc qua
 * URI `mode=ro`; ghi qua sqlite3 CLI + `PRAGMA busy_timeout` (như P2.5
 * thread_memory — không thêm dependency). Không bao giờ SELECT cột `phone`
 * hay ghi bảng messages/users/groups.
 */

import { execFile } from 'node:child_process';
import { STORE_PATH, sqlStr, sqlNum, validThreadId, validThreadType } from './store.mjs';

/** Lần đọc quá cũ sau 2 giờ → gửi lại phải đọc lại lịch sử. */
export const CONTEXT_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export const CONTEXT_READS_SCHEMA = `CREATE TABLE IF NOT EXISTS context_reads (
  thread_id TEXT NOT NULL,
  thread_type INTEGER NOT NULL,
  read_at_ms INTEGER NOT NULL,
  msg_count INTEGER NOT NULL DEFAULT 0,
  latest_msg_ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (thread_id, thread_type)
)`;

function runSqlite(dbPath, args) {
  return new Promise((resolve, reject) => {
    execFile('sqlite3', args, { timeout: 30_000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`sqlite3 loi: ${String(stderr || '').trim() || err.message}`));
      resolve(String(stdout || ''));
    });
  });
}

async function queryDb(dbPath, sql) {
  const out = (await runSqlite(dbPath, ['-json', `file:${dbPath}?mode=ro`, sql])).trim();
  if (!out) return [];
  const rows = JSON.parse(out);
  return Array.isArray(rows) ? rows : [];
}

async function execDb(dbPath, sql) {
  await runSqlite(dbPath, [dbPath, `PRAGMA busy_timeout=10000; ${sql}`]);
}

/** Tạo bảng `context_reads` nếu chưa có (idempotent — chạy lại an toàn). */
export async function ensureContextReadsTable(dbPath = STORE_PATH) {
  await execDb(dbPath, CONTEXT_READS_SCHEMA);
}

/**
 * Ghi nhận 1 lần đọc lịch sử của thread (UPSERT: 1 dòng/thread, ghi đè
 * lần đọc mới nhất). `latestMsgMs` = timestamp_ms lớn nhất trong số tin
 * vừa đọc (0 nếu thread chưa có tin nào). Trả snapshot đã ghi.
 */
export async function recordContextRead(threadId, threadType, { msgCount = 0, latestMsgMs = 0 } = {}, { dbPath = STORE_PATH, now = () => Date.now() } = {}) {
  const tid = validThreadId(threadId);
  const tt = validThreadType(threadType);
  const count = Math.max(Number(msgCount) || 0, 0);
  const latest = Math.max(Number(latestMsgMs) || 0, 0);
  const readAtMs = now();
  await ensureContextReadsTable(dbPath);
  await execDb(
    dbPath,
    `INSERT INTO context_reads (thread_id, thread_type, read_at_ms, msg_count, latest_msg_ms) `
    + `VALUES (${sqlStr(tid)}, ${tt}, ${sqlNum(readAtMs)}, ${sqlNum(count)}, ${sqlNum(latest)}) `
    + `ON CONFLICT(thread_id, thread_type) DO UPDATE SET `
    + `read_at_ms=excluded.read_at_ms, msg_count=excluded.msg_count, latest_msg_ms=excluded.latest_msg_ms`,
  );
  return { threadId: tid, msgCount: count, readAtMs, latestMsgMs: latest };
}

/**
 * Tiện ích cho wiring: tính snapshot từ chính các dòng vừa đọc (dùng cho
 * `zalo_reply_context` — rows đã có sẵn trong case đó). Mỗi dòng cần
 * `timestamp_ms` (chấp nhận cả `ts`). Rồi ghi như recordContextRead.
 */
export async function recordContextReadFromRows(threadId, threadType, rows, opts = {}) {
  const list = Array.isArray(rows) ? rows : [];
  let latest = 0;
  for (const r of list) {
    const ts = Number(r?.timestamp_ms ?? r?.ts) || 0;
    if (ts > latest) latest = ts;
  }
  return recordContextRead(threadId, threadType, { msgCount: list.length, latestMsgMs: latest }, opts);
}

/** Tin đến (is_self=0) mới nhất của thread, theo kho messages. 0 nếu chưa có. */
export async function getLatestInboundMs(threadId, threadType, { dbPath = STORE_PATH } = {}) {
  const tid = validThreadId(threadId);
  const tt = validThreadType(threadType);
  try {
    const rows = await queryDb(
      dbPath,
      `SELECT MAX(timestamp_ms) AS mx FROM messages WHERE thread_id=${sqlStr(tid)} AND thread_type=${tt} AND is_self=0`,
    );
    return Number(rows[0]?.mx) || 0;
  } catch {
    // Kho chưa có bảng messages (kho test trống): coi như chưa có tin đến.
    return 0;
  }
}

/**
 * Kiểm tra luật cứng trước khi gửi. Throw lỗi tiếng Việt (mã `guard: ...`)
 * khi: chưa từng đọc lịch sử thread này; lần đọc quá 2 giờ; hoặc có tin
 * đến mới về sau lần đọc. Qua thì trả snapshot `{ threadId, msgCount,
 * readAtMs, latestMsgMs }` để wiring log kèm audit.
 *
 * Thứ tự kiểm tra: chưa đọc → quá cũ → có tin mới (stale).
 */
export async function assertContextRead(threadId, threadType, { dbPath = STORE_PATH, now = () => Date.now() } = {}) {
  const tid = validThreadId(threadId);
  const tt = validThreadType(threadType);
  let rows = [];
  try {
    rows = await queryDb(
      dbPath,
      `SELECT read_at_ms, msg_count, latest_msg_ms FROM context_reads WHERE thread_id=${sqlStr(tid)} AND thread_type=${tt}`,
    );
  } catch {
    // Chưa có bảng context_reads (chưa migration): coi như chưa đọc.
    rows = [];
  }
  const row = rows[0];
  if (!row) {
    throw new Error(
      'guard: context_not_read — chưa đọc lịch sử thread này trước khi gửi; '
      + 'gọi zalo_reply_context (hoặc zalo_get_history / zalo_get_history_range / zalo_search_history) '
      + 'của đúng thread trước rồi gửi lại',
    );
  }
  const readAtMs = Number(row.read_at_ms) || 0;
  const msgCount = Number(row.msg_count) || 0;
  const latestMsgMs = Number(row.latest_msg_ms) || 0;
  const t = now();
  if (t - readAtMs > CONTEXT_MAX_AGE_MS) {
    throw new Error(
      'guard: context_expired — lần đọc lịch sử đã quá 2 giờ; '
      + 'đọc lại lịch sử thread này rồi gửi lại',
    );
  }
  const latestInboundMs = await getLatestInboundMs(tid, tt, { dbPath });
  if (latestInboundMs > readAtMs) {
    throw new Error(
      'guard: context_stale — có tin đến mới sau lần đọc lịch sử; '
      + 'đọc lại lịch sử thread này rồi gửi lại',
    );
  }
  return { threadId: tid, msgCount, readAtMs, latestMsgMs };
}
