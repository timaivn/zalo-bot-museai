/**
 * pending.mjs — P3.3 (dot 3) — Hang cho duyet nhap trong SQLite.
 *
 * Module doc lap: KHONG tu wiring vao server.mjs / client.py / guard.mjs.
 * Coordinator wiring sau (giong cach interactions.mjs / kb.mjs export
 * TOOLS + handle* de server.mjs import).
 *
 * Bang `pending_replies` (migration P3.3, co backup WAL-safe truoc khi tao):
 *   id, thread_id, thread_type, draft_text, category ('hold' mac dinh),
 *   status ('pending' mac dinh), claim_by, claim_at_ms, created_at_ms,
 *   expires_at_ms, decided_by, decided_at_ms.
 *   CHECK (status IN ('pending','approved','rejected','sent','expired')).
 * TTL nhap cho duyet: 24h (plan 07 §7/Q3). Claim chong gui doi: timeout
 * 10 phut (plan 04) — claim chi thang khi status=pending VA (chua ai
 * claim HOAC claim da qua 10 phut), dung UPDATE ... WHERE co dieu kien
 * de chong race (kiem tra so dong doi duoc).
 *
 * Doc/ghi kho qua sqlite3 CLI (co che giong bin/store.mjs: khong them
 * dependency, CLI co san tren VM), tai su dung sqlStr/sqlNum/
 * validThreadId/validThreadType tu store.mjs. Duong dan kho mac dinh la
 * STORE_PATH; test don vi doi qua setPendingStorePath() hoac
 * ctx.storePath de chay tren kho tam/copy — KHONG chay tren kho that.
 * Khong gui tin Zalo, khong qua guard (chi doc/ghi kho noi bo).
 */

import { execFile } from 'node:child_process';
import { STORE_PATH, sqlStr, sqlNum, validThreadId, validThreadType } from './store.mjs';

export const PENDING_TTL_MS = 24 * 60 * 60 * 1000; // 24h — plan 07 §7/Q3
export const CLAIM_TIMEOUT_MS = 10 * 60 * 1000; // 10 phut — plan 04
export const MAX_DRAFT_CHARS = 2000;
export const MAX_CATEGORY_CHARS = 50;
export const PENDING_STATUSES = ['pending', 'approved', 'rejected', 'sent', 'expired'];
export const DEFAULT_LIST_LIMIT = 20;
export const MAX_LIST_LIMIT = 100;

/** DDL da chay tren kho that (migration P3.3). De coordinator dung lai khi can. */
export const PENDING_SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS pending_replies (id INTEGER PRIMARY KEY AUTOINCREMENT, thread_id TEXT NOT NULL, thread_type INTEGER NOT NULL, draft_text TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'hold', status TEXT NOT NULL DEFAULT 'pending', claim_by TEXT, claim_at_ms INTEGER, created_at_ms INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL, decided_by TEXT, decided_at_ms INTEGER, CHECK (status IN ('pending','approved','rejected','sent','expired'))); CREATE INDEX IF NOT EXISTS idx_pending_replies_status_expires ON pending_replies(status, expires_at_ms)`;

let storePath = STORE_PATH;

/** Doi kho SQLite ma module doc/ghi (test don vi dung kho tam). */
export function setPendingStorePath(p) {
  if (!p || typeof p !== 'string') throw new Error('duong dan kho khong hop le');
  storePath = p;
  return storePath;
}

export function getPendingStorePath() {
  return storePath;
}

function resolveStorePath(ctx) {
  return (ctx && typeof ctx.storePath === 'string' && ctx.storePath) || storePath;
}

function runSqlite(args) {
  return new Promise((resolve, reject) => {
    execFile('sqlite3', args, { timeout: 30_000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`sqlite3 loi: ${String(stderr || '').trim() || err.message}`));
      resolve(String(stdout || ''));
    });
  });
}

/** SELECT chi-doc, tra mang rows (JSON). Khong co dong -> []. */
async function queryDb(path, sql) {
  const out = (await runSqlite(['-json', `file:${path}?mode=ro`, sql])).trim();
  if (!out) return [];
  const rows = JSON.parse(out);
  return Array.isArray(rows) ? rows : [];
}

/** Cau ghi: tra ket qua SELECT cuoi cung (neu co), dung de lay last_insert_rowid()/changes().
 *  Luu y: KHONG dung `PRAGMA busy_timeout=...;` chung lenh -json — PRAGMA
 *  tu tra 1 dong ket qua lam vo JSON (2 mang noi nhau). Dung dot-command
 *  `.timeout 10000` (khong co output) thay the, cung 1 ket noi. */
async function execDb(path, sql) {
  const out = (await runSqlite(['-json', path, '.timeout 10000', sql])).trim();
  if (!out) return [];
  const rows = JSON.parse(out);
  return Array.isArray(rows) ? rows : [];
}

async function getReplyById(path, id) {
  const rows = await queryDb(path, `SELECT * FROM pending_replies WHERE id = ${sqlNum(id)}`);
  return rows[0] || null;
}

function validDraftText(v) {
  const s = String(v ?? '');
  if (!s.trim()) throw new Error('noi dung nhap khong duoc de trong');
  if ([...s].length > MAX_DRAFT_CHARS) throw new Error(`noi dung nhap vuot qua ${MAX_DRAFT_CHARS} ky tu`);
  return s;
}

function validCategory(v) {
  const s = String(v ?? 'hold').trim() || 'hold';
  if ([...s].length > MAX_CATEGORY_CHARS) throw new Error('category qua dai');
  return s;
}

function validStatus(v) {
  const s = String(v ?? '').trim();
  if (!PENDING_STATUSES.includes(s)) throw new Error(`status khong hop le: ${s}`);
  return s;
}

function validId(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Error('id nhap khong hop le');
  return n;
}

function validClaimBy(v) {
  const s = String(v ?? '').trim();
  if (!s) throw new Error('claimBy khong duoc de trong');
  return s;
}

// ---------------------------------------------------------------------------
// 5 ham nghiep vu (dung truc tiep trong test; handlePending goi lai)
// ---------------------------------------------------------------------------

/** Tao nhap pending, expires_at = now + 24h. */
export async function createPendingReply(args, ctx) {
  const path = resolveStorePath(ctx);
  const threadId = validThreadId(args?.threadId);
  const threadType = validThreadType(args?.threadType);
  const draftText = validDraftText(args?.draftText);
  const category = validCategory(args?.category);
  const now = Date.now();
  const rows = await execDb(
    path,
    `INSERT INTO pending_replies (thread_id, thread_type, draft_text, category, status, created_at_ms, expires_at_ms) VALUES (${sqlStr(threadId)}, ${threadType}, ${sqlStr(draftText)}, ${sqlStr(category)}, 'pending', ${now}, ${now + PENDING_TTL_MS}); SELECT last_insert_rowid() AS id;`,
  );
  const id = rows[0]?.id;
  if (!id) throw new Error('tao nhap that bai (khong lay duoc id)');
  return getReplyById(path, id);
}

/** Liet ke nhap, mac dinh chi pending, cu nhat truoc. */
export async function listPendingReplies(args, ctx) {
  const path = resolveStorePath(ctx);
  const status = args?.status === undefined || args?.status === null || args?.status === ''
    ? 'pending'
    : validStatus(args.status);
  const where = [`status = ${sqlStr(status)}`];
  if (args?.threadId !== undefined && args?.threadId !== null && args?.threadId !== '') {
    where.push(`thread_id = ${sqlStr(validThreadId(args.threadId))}`);
  }
  let limit = Number(args?.limit ?? DEFAULT_LIST_LIMIT);
  if (!Number.isFinite(limit)) throw new Error('limit khong hop le');
  limit = Math.min(Math.max(Math.trunc(limit), 1), MAX_LIST_LIMIT);
  const replies = await queryDb(
    path,
    `SELECT * FROM pending_replies WHERE ${where.join(' AND ')} ORDER BY created_at_ms ASC, id ASC LIMIT ${limit}`,
  );
  return { replies, count: replies.length };
}

/** Claim chong gui doi: chi thang khi pending VA (chua claim HOAC claim qua 10 phut). */
export async function claimPendingReply(args, ctx) {
  const path = resolveStorePath(ctx);
  const id = validId(args?.id);
  const claimBy = validClaimBy(args?.claimBy);
  const now = Date.now();
  const row = await getReplyById(path, id);
  if (!row) throw new Error(`khong tim thay nhap id=${id}`);
  if (row.status !== 'pending') throw new Error(`nhap id=${id} khong con o trang thai cho duyet (hien: ${row.status})`);
  if (row.claim_by && row.claim_at_ms !== null && now - Number(row.claim_at_ms) < CLAIM_TIMEOUT_MS) {
    throw new Error(`nhap id=${id} dang duoc xu ly boi ${row.claim_by} (claim trong 10 phut)`);
  }
  // UPDATE co dieu kien: neu co tien trinh khac claim truoc trong tich tac, changes()=0.
  const changed = await execDb(
    path,
    `UPDATE pending_replies SET claim_by = ${sqlStr(claimBy)}, claim_at_ms = ${now} WHERE id = ${id} AND status = 'pending' AND (claim_by IS NULL OR claim_at_ms IS NULL OR claim_at_ms <= ${now - CLAIM_TIMEOUT_MS}); SELECT changes() AS n;`,
  );
  if ((changed[0]?.n ?? 0) !== 1) {
    throw new Error(`claim nhap id=${id} that bai do xung dot (co nguoi khac claim truoc)`);
  }
  return getReplyById(path, id);
}

/**
 * Quyet nhap: approved | rejected. Chi quyet duoc nhap pending.
 * Quyet la quyen cua chu nhan — ke ca nhap da claim boi nguoi khac
 * van quyet duoc (claim chi chong gui doi, khong khoa quyet).
 */
export async function decidePendingReply(args, ctx) {
  const path = resolveStorePath(ctx);
  const id = validId(args?.id);
  const decision = String(args?.decision ?? '').trim();
  if (decision !== 'approved' && decision !== 'rejected') {
    throw new Error('decision phai la approved hoac rejected');
  }
  const decidedBy = String(args?.decidedBy ?? '').trim();
  if (!decidedBy) throw new Error('decidedBy khong duoc de trong');
  const now = Date.now();
  const row = await getReplyById(path, id);
  if (!row) throw new Error(`khong tim thay nhap id=${id}`);
  if (row.status !== 'pending') throw new Error(`nhap id=${id} khong con o trang thai cho duyet (hien: ${row.status})`);
  const changed = await execDb(
    path,
    `UPDATE pending_replies SET status = ${sqlStr(decision)}, decided_by = ${sqlStr(decidedBy)}, decided_at_ms = ${now}, claim_by = NULL, claim_at_ms = NULL WHERE id = ${id} AND status = 'pending'; SELECT changes() AS n;`,
  );
  if ((changed[0]?.n ?? 0) !== 1) {
    throw new Error(`quyet nhap id=${id} that bai do xung dot trang thai`);
  }
  return getReplyById(path, id);
}

/** Quet pending qua expires_at -> status=expired, tra so dong doi. */
export async function expirePendingReplies(args, ctx) {
  const path = resolveStorePath(ctx);
  const now = Date.now();
  const changed = await execDb(
    path,
    `UPDATE pending_replies SET status = 'expired' WHERE status = 'pending' AND expires_at_ms <= ${now}; SELECT changes() AS n;`,
  );
  return { expired: changed[0]?.n ?? 0, at_ms: now };
}

// ---------------------------------------------------------------------------
// Dinh nghia tool (coordinator wiring vao server.mjs: TOOLS + case runTool
// + ALLOWED_TOOLS trong client.py) — module nay KHONG tu wiring.
// ---------------------------------------------------------------------------

export const PENDING_TOOLS = [
  {
    name: 'zalo_create_pending_reply',
    description: 'Tao nhap tra loi cho duyet (hang cho P3.3): nhap moi o trang thai pending, tu het han sau 24h. draftText rong hoac qua 2000 ky tu thi loi.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        draftText: { type: 'string', description: 'Noi dung nhap (1-2000 ky tu)' },
        category: { type: 'string', description: 'Phan loai nhap, mac dinh "hold"' },
      },
      required: ['threadId', 'threadType', 'draftText'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_list_pending_replies',
    description: 'Liet ke nhap trong hang cho duyet (P3.3), mac dinh chi nhap pending, cu nhat truoc.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Loc theo trang thai (pending/approved/rejected/sent/expired); mac dinh pending', enum: PENDING_STATUSES },
        threadId: { type: 'string', description: 'Loc theo thread (tuy chon)' },
        limit: { type: 'integer', description: 'So nhap toi da, mac dinh 20, toi da 100' },
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_claim_pending_reply',
    description: 'Claim 1 nhap de xu ly, chong 2 tien trinh gui doi (P3.3). Chi claim duoc nhap pending ma chua ai claim hoac claim da qua 10 phut; claim trung trong 10 phut thi loi.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'integer', description: 'ID nhap trong bang pending_replies' },
        claimBy: { type: 'string', description: 'Ai claim nhap nay (ten dinh danh, vd. owner)' },
      },
      required: ['id', 'claimBy'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_decide_pending_reply',
    description: 'Duyet hoac tu choi 1 nhap cho duyet (P3.3). Chi quyet duoc nhap pending; ke ca nhap da claim boi nguoi khac van quyet duoc (quyet la quyen cua chu nhan).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'integer', description: 'ID nhap trong bang pending_replies' },
        decision: { type: 'string', description: 'approved = duyet, rejected = tu choi', enum: ['approved', 'rejected'] },
        decidedBy: { type: 'string', description: 'Ai quyet nhap nay (ten dinh danh, vd. owner)' },
      },
      required: ['id', 'decision', 'decidedBy'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_expire_pending_replies',
    description: 'Quet hang cho: nhap pending nao qua han 24h thi chuyen sang expired (P3.3). Tra so nhap vua het han.',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
      additionalProperties: false,
    },
  },
];

/** Dispatcher cho coordinator (server.mjs se goi handlePending trong runTool). */
export async function handlePending(name, args, ctx = {}) {
  switch (name) {
    case 'zalo_create_pending_reply':
      return createPendingReply(args, ctx);
    case 'zalo_list_pending_replies':
      return listPendingReplies(args, ctx);
    case 'zalo_claim_pending_reply':
      return claimPendingReply(args, ctx);
    case 'zalo_decide_pending_reply':
      return decidePendingReply(args, ctx);
    case 'zalo_expire_pending_replies':
      return expirePendingReplies(args, ctx);
    default:
      throw new Error(`cong cu pending khong biet: ${name}`);
  }
}
