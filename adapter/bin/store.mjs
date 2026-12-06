/**
 * bin/store.mjs — đọc/ghi kho SQLite của sidecar Zalo (đợt 1+2, P1.1/P1.4/
 * P1.6/P1.7/P2.4/P2.5).
 *
 * Vì sao dùng sqlite3 CLI thay vì thư viện: adapter chỉ có 1 dependency
 * (`ws`); không thêm dependency mới. CLI có sẵn trên VM (sqlite3 3.45.1).
 *
 * - Đọc: URI `file:...?mode=ro` — chỉ đọc, không bao giờ ghi qua đường này.
 * - Ghi: chỉ P2.5 (`thread_memory`) dùng execStore, có `PRAGMA busy_timeout`
 *   để khỏi kẹt khi sidecar đang ghi tin mới. Ghi KHÔNG chạm bảng messages/
 *   users/groups — chỉ bảng thread_memory do đợt này tạo.
 * - Không bao giờ SELECT cột `phone` (users) hay trả SĐT ra ngoài.
 * - Mọi giá trị đưa vào SQL đều qua sqlStr/sqlNum (escape dấu ' / ép số),
 *   không nối chuỗi thô từ tham số tool.
 */
import { execFile } from 'node:child_process';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

export const STORE_DIR = process.env.ZALO_SIDECAR_DIR
  || join(homedir(), 'workspace', 'tools', 'repos', '2anh-zalo-bot');
export const STORE_PATH = join(STORE_DIR, 'data', 'zalo.sqlite');
export const STORE_URI = `file:${STORE_PATH}?mode=ro`;

function runSqlite(args) {
  return new Promise((resolve, reject) => {
    execFile('sqlite3', args, { timeout: 30_000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`sqlite3 loi: ${String(stderr || '').trim() || err.message}`));
      resolve(String(stdout || ''));
    });
  });
}

/** Chạy SELECT chỉ-đọc, trả mảng rows (JSON). Không có dòng → []. */
export async function queryStore(sql) {
  const out = (await runSqlite(['-json', STORE_URI, sql])).trim();
  if (!out) return [];
  const rows = JSON.parse(out);
  return Array.isArray(rows) ? rows : [];
}

/** Chạy câu ghi (chỉ dùng cho thread_memory, P2.5). */
export async function execStore(sql) {
  await runSqlite([STORE_PATH, `PRAGMA busy_timeout=10000; ${sql}`]);
}

/** Escape chuỗi đưa vào SQL: ' → ''. */
export function sqlStr(v) {
  return `'${String(v ?? '').replace(/'/g, "''")}'`;
}

/** Ép số nguyên, ném lỗi nếu không phải số. */
export function sqlNum(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error('so khong hop le');
  return String(Math.trunc(n));
}

/** threadId phải là dãy chữ số (UID Zalo). */
export function validThreadId(v) {
  const s = String(v || '').trim();
  if (!/^\d{5,30}$/.test(s)) throw new Error('threadId phai la chu so (5-30 ky tu)');
  return s;
}

/** threadType: 0 = DM, 1 = nhóm. */
export function validThreadType(v) {
  const n = Number(v);
  if (n !== 0 && n !== 1) throw new Error('threadType phai la 0 (rieng) hoac 1 (nhom)');
  return n;
}
