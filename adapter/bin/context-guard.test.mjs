/**
 * Unit test cho bin/context-guard.mjs (P3.2, đợt 3).
 * Chay: node bin/context-guard.test.mjs  (khong can bridge, khong gui that)
 *
 * Chay HOAN TOAN tren kho TAM: copy kho that bang sqlite3 `.backup` vao
 * /tmp (snapshot nhat quan, gom ca WAL), test xong xoa thu muc tam.
 * Khong ghi gi vao kho that, khong in threadId/UID ra log.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { STORE_PATH } from './store.mjs';
import {
  CONTEXT_MAX_AGE_MS,
  ensureContextReadsTable,
  recordContextRead,
  recordContextReadFromRows,
  assertContextRead,
} from './context-guard.mjs';

let pass = 0;
let fail = 0;
const failures = [];

async function check(name, fn) {
  try {
    await fn();
    pass += 1;
    console.log(`PASS ${name}`);
  } catch (err) {
    fail += 1;
    failures.push(name);
    console.log(`FAIL ${name}: ${err?.message || err}`);
  }
}

function runSqlite(dbPath, args) {
  return new Promise((resolve, reject) => {
    execFile('sqlite3', args, { timeout: 30_000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`sqlite3 loi: ${String(stderr || '').trim() || err.message}`));
      resolve(String(stdout || ''));
    });
  });
}

async function queryTmp(dbPath, sql) {
  const out = (await runSqlite(dbPath, ['-json', `file:${dbPath}?mode=ro`, sql])).trim();
  if (!out) return [];
  const rows = JSON.parse(out);
  return Array.isArray(rows) ? rows : [];
}

async function execTmp(dbPath, sql) {
  await runSqlite(dbPath, [dbPath, `PRAGMA busy_timeout=10000; ${sql}`]);
}

// --- main ---
const dir = await mkdtemp(join(tmpdir(), 'zalo-p32-test-'));
const testDb = join(dir, 'test.sqlite');
try {
  // Snapshot kho that -> kho tam (WAL-safe, nhu backup P2.5).
  await runSqlite(STORE_PATH, [STORE_PATH, `.backup '${testDb}'`]);
  await ensureContextReadsTable(testDb);

  // 3 thread that co it nhat 1 tin den (khong in ID ra log).
  const threads = await queryTmp(
    testDb,
    `SELECT thread_id, thread_type, MAX(timestamp_ms) AS mx, COUNT(*) AS c FROM messages `
    + `WHERE is_self=0 GROUP BY thread_id, thread_type HAVING COUNT(*) >= 1 ORDER BY mx DESC LIMIT 3`,
  );
  assert.equal(threads.length, 3, 'can 3 thread co tin den de test');
  const [A, B, C] = threads;

  const T0 = Date.now();
  let nowMs = T0;
  const opts = () => ({ dbPath: testDb, now: () => nowMs });
  const esc = (v) => String(v).replace(/'/g, "''");

  await check('(a) chua doc -> assert throw context_not_read', async () => {
    await assert.rejects(() => assertContextRead(A.thread_id, A.thread_type, opts()), /guard: context_not_read/);
  });

  await check('(b) doc xong -> assert qua + snapshot dung', async () => {
    nowMs = T0;
    const snap = await recordContextRead(A.thread_id, A.thread_type, { msgCount: 5, latestMsgMs: Number(A.mx) }, opts());
    assert.deepEqual(snap, { threadId: String(A.thread_id), msgCount: 5, readAtMs: T0, latestMsgMs: Number(A.mx) });
    const back = await assertContextRead(A.thread_id, A.thread_type, opts());
    assert.deepEqual(back, snap);
  });

  await check('(c) co tin den moi sau lan doc -> assert throw context_stale', async () => {
    nowMs = T0;
    const sample = (await queryTmp(testDb,
      `SELECT account_id, sender_uid FROM messages WHERE thread_id='${esc(A.thread_id)}' AND thread_type=${Number(A.thread_type)} AND is_self=0 LIMIT 1`))[0];
    const newTs = T0 + 60_000;
    await execTmp(testDb,
      `INSERT INTO messages (identity_key, account_id, thread_id, thread_type, sender_uid, sender_name, text, msg_type, timestamp_ms, is_self, source, created_at_ms, updated_at_ms) `
      + `VALUES ('p32-test-a', '${esc(sample.account_id)}', '${esc(A.thread_id)}', ${Number(A.thread_type)}, '${esc(sample.sender_uid)}', '', 'tin test P3.2 tren kho tam', '', ${newTs}, 0, 'test', ${newTs}, ${newTs})`);
    await assert.rejects(() => assertContextRead(A.thread_id, A.thread_type, opts()), /guard: context_stale/);
  });

  await check('(d) lan doc >2h -> assert throw context_expired', async () => {
    nowMs = T0;
    await recordContextRead(B.thread_id, B.thread_type, { msgCount: 3, latestMsgMs: Number(B.mx) }, opts());
    nowMs = T0 + CONTEXT_MAX_AGE_MS + 1000;
    await assert.rejects(() => assertContextRead(B.thread_id, B.thread_type, opts()), /guard: context_expired/);
  });

  await check('(e) doc thread A khong mo duoc gui thread C', async () => {
    nowMs = T0;
    await assert.rejects(() => assertContextRead(C.thread_id, C.thread_type, opts()), /guard: context_not_read/);
  });

  await check('(f) ghi de (UPSERT): 1 dong/thread, lan doc moi thang', async () => {
    nowMs = T0 + 120_000; // sau tin moi chen o (c)
    const snap = await recordContextRead(A.thread_id, A.thread_type, { msgCount: 6, latestMsgMs: T0 + 60_000 }, opts());
    assert.equal(snap.msgCount, 6);
    const rows = await queryTmp(testDb, `SELECT COUNT(*) AS c FROM context_reads WHERE thread_id='${esc(A.thread_id)}' AND thread_type=${Number(A.thread_type)}`);
    assert.equal(Number(rows[0].c), 1, 'chi 1 dong cho thread A');
    const back = await assertContextRead(A.thread_id, A.thread_type, opts());
    assert.deepEqual(back, snap);
  });

  await check('(g) recordContextReadFromRows: dem + latest = max timestamp', async () => {
    nowMs = T0;
    const snap = await recordContextReadFromRows(C.thread_id, C.thread_type,
      [{ timestamp_ms: 1000 }, { timestamp_ms: 3000 }, { timestamp_ms: 2000 }], opts());
    assert.equal(snap.msgCount, 3);
    assert.equal(snap.latestMsgMs, 3000);
    const back = await assertContextRead(C.thread_id, C.thread_type, opts());
    assert.deepEqual(back, snap);
  });

  await check('(h) ranh gioi: doc dung 2h -> qua (qua 2h moi throw)', async () => {
    nowMs = T0;
    await recordContextRead(B.thread_id, B.thread_type, { msgCount: 3, latestMsgMs: Number(B.mx) }, opts());
    nowMs = T0 + CONTEXT_MAX_AGE_MS; // dung 2h, chua qua
    const back = await assertContextRead(B.thread_id, B.thread_type, opts());
    assert.equal(back.readAtMs, T0);
  });

  console.log(`\ncontext-guard: ${pass} PASS, ${fail} FAIL${failures.length ? ` — fail: ${failures.join(', ')}` : ''}`);
} finally {
  await rm(dir, { recursive: true, force: true }).catch(() => {});
}
process.exit(fail ? 1 : 0);
