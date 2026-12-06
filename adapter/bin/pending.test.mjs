/**
 * Unit test cho bin/pending.mjs (P3.3 — hang cho duyet nhap).
 * Chay: node bin/pending.test.mjs  (khong can bridge, khong gui that)
 *
 * QUAN TRONG: test chay tren BAN SAO TAM cua kho (sqlite3 `.backup`
 * WAL-safe vao thu muc tam), KHONG chay tren kho that. Cuoi test xoa
 * thu muc tam.
 */
import assert from 'node:assert/strict';
import { execFileSync, execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { STORE_PATH } from './store.mjs';
import {
  PENDING_TOOLS,
  handlePending,
  setPendingStorePath,
} from './pending.mjs';

const TMPDIR = mkdtempSync(join(tmpdir(), 'pending-test-'));
const TEMP_DB = join(TMPDIR, 'zalo-test.sqlite');
// Ban sao WAL-safe tu kho that (chi lay schema + du lieu hien co).
execFileSync('sqlite3', [STORE_PATH, `.backup ${TEMP_DB}`]);
setPendingStorePath(TEMP_DB);

function runSqliteCli(args, sql) {
  return new Promise((resolve, reject) => {
    execFile('sqlite3', args, { timeout: 30_000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`sqlite3 loi: ${String(stderr || '').trim() || err.message}`));
      resolve(String(stdout || ''));
    });
  });
}

/** Ghi truc tiep len kho TAM (chi dung de dung du lieu test: nhap het han, claim cu). */
async function execTemp(sql) {
  await runSqliteCli([TEMP_DB, `PRAGMA busy_timeout=10000; ${sql}`]);
}

async function queryTemp(sql) {
  const out = (await runSqliteCli(['-json', `file:${TEMP_DB}?mode=ro`, sql])).trim();
  return out ? JSON.parse(out) : [];
}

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

async function throwsVi(fn, re) {
  let threw = null;
  try {
    await fn();
  } catch (err) {
    threw = err;
  }
  assert.ok(threw, 'le ra phai throw nhung khong throw');
  if (re) assert.match(String(threw.message), re);
  return threw;
}

const THREAD = '6387627562054942050'; // Tesst (chi dung lam id test trong kho tam)

// --- 0. Khai bao tool ---
await check('0/9 PENDING_TOOLS co du 5 tool dung ten', () => {
  assert.deepEqual(
    PENDING_TOOLS.map((t) => t.name),
    [
      'zalo_create_pending_reply',
      'zalo_list_pending_replies',
      'zalo_claim_pending_reply',
      'zalo_decide_pending_reply',
      'zalo_expire_pending_replies',
    ],
  );
});

// --- 1. Tao -> list thay ---
let draftA;
await check('1/9 tao nhap -> list pending thay, cu nhat truoc', async () => {
  draftA = await handlePending('zalo_create_pending_reply', {
    threadId: THREAD, threadType: 1, draftText: 'Xin chao, day la nhap test P3.3',
  });
  assert.ok(draftA.id > 0);
  assert.equal(draftA.status, 'pending');
  assert.equal(draftA.category, 'hold');
  assert.equal(draftA.expires_at_ms - draftA.created_at_ms, 24 * 60 * 60 * 1000);
  const list = await handlePending('zalo_list_pending_replies', {});
  assert.ok(list.replies.some((r) => r.id === draftA.id));
  assert.ok(list.replies.every((r) => r.status === 'pending'));
});

// --- 2. Claim lan 1 ok, claim lan 2 trong 10 phut -> throw ---
await check('2/9 claim lan 1 ok, claim lan 2 trong 10 phut -> throw', async () => {
  const claimed = await handlePending('zalo_claim_pending_reply', { id: draftA.id, claimBy: 'owner' });
  assert.equal(claimed.claim_by, 'owner');
  assert.ok(claimed.claim_at_ms > 0);
  await throwsVi(
    () => handlePending('zalo_claim_pending_reply', { id: draftA.id, claimBy: 'nguoi-khac' }),
    /dang duoc xu ly boi owner/,
  );
});

// --- 3. Decide approved ok, decide lai -> throw ---
await check('3/9 decide approved ok, decide lai -> throw', async () => {
  const decided = await handlePending('zalo_decide_pending_reply', {
    id: draftA.id, decision: 'approved', decidedBy: 'owner',
  });
  assert.equal(decided.status, 'approved');
  assert.equal(decided.decided_by, 'owner');
  assert.equal(decided.claim_by, null);
  await throwsVi(
    () => handlePending('zalo_decide_pending_reply', { id: draftA.id, decision: 'rejected', decidedBy: 'owner' }),
    /khong con o trang thai cho duyet/,
  );
});

// --- 4. Nhap het han (expires_at qua khu) -> expire quet doi status ---
await check('4/9 nhap het han -> expire quet sang expired, nhap chua het han giu nguyen', async () => {
  const now = Date.now();
  await execTemp(
    `INSERT INTO pending_replies (thread_id, thread_type, draft_text, category, status, created_at_ms, expires_at_ms) VALUES ('${THREAD}', 1, 'nhap da het han', 'hold', 'pending', ${now - 25 * 60 * 60 * 1000}, ${now - 60 * 1000});`,
  );
  const fresh = await handlePending('zalo_create_pending_reply', {
    threadId: THREAD, threadType: 1, draftText: 'nhap moi chua het han',
  });
  const res = await handlePending('zalo_expire_pending_replies', {});
  assert.equal(res.expired, 1);
  const expired = (await queryTemp(`SELECT status FROM pending_replies WHERE draft_text = 'nhap da het han'`))[0];
  assert.equal(expired.status, 'expired');
  const stillPending = (await queryTemp(`SELECT status FROM pending_replies WHERE id = ${fresh.id}`))[0];
  assert.equal(stillPending.status, 'pending');
  // Quet lan 2: khong con gi de het han.
  const res2 = await handlePending('zalo_expire_pending_replies', {});
  assert.equal(res2.expired, 0);
});

// --- 5. Draft rong -> throw; draft >2000 ky tu -> throw ---
await check('5/9 tao draft rong / chi khoang trang / >2000 ky tu -> throw', async () => {
  await throwsVi(
    () => handlePending('zalo_create_pending_reply', { threadId: THREAD, threadType: 1, draftText: '' }),
    /khong duoc de trong/,
  );
  await throwsVi(
    () => handlePending('zalo_create_pending_reply', { threadId: THREAD, threadType: 1, draftText: '   ' }),
    /khong duoc de trong/,
  );
  await throwsVi(
    () => handlePending('zalo_create_pending_reply', { threadId: THREAD, threadType: 1, draftText: 'x'.repeat(2001) }),
    /vuot qua 2000 ky tu/,
  );
});

// --- 6. Claim qua 10 phut -> claim lai duoc (nguoi khac) ---
await check('6/9 claim da qua 10 phut -> nguoi khac claim lai duoc', async () => {
  const d = await handlePending('zalo_create_pending_reply', {
    threadId: THREAD, threadType: 0, draftText: 'nhap test claim timeout',
  });
  await handlePending('zalo_claim_pending_reply', { id: d.id, claimBy: 'owner' });
  // Gia lap claim cu: lui claim_at_ms ve 11 phut truoc.
  await execTemp(`UPDATE pending_replies SET claim_at_ms = ${Date.now() - 11 * 60 * 1000} WHERE id = ${d.id}`);
  const reclaimed = await handlePending('zalo_claim_pending_reply', { id: d.id, claimBy: 'nguoi-khac' });
  assert.equal(reclaimed.claim_by, 'nguoi-khac');
});

// --- 7. Decide duoc ke ca nhap da claim boi nguoi khac ---
await check('7/9 decide rejected duoc ke ca nhap da claim boi nguoi khac', async () => {
  const d = await handlePending('zalo_create_pending_reply', {
    threadId: THREAD, threadType: 0, draftText: 'nhap test decide sau claim',
  });
  await handlePending('zalo_claim_pending_reply', { id: d.id, claimBy: 'nguoi-khac' });
  const decided = await handlePending('zalo_decide_pending_reply', {
    id: d.id, decision: 'rejected', decidedBy: 'owner',
  });
  assert.equal(decided.status, 'rejected');
});

// --- 8. List loc theo status + threadId; claim/decide nhap khong co -> throw ---
await check('8/9 list loc status/threadId; claim + decide id khong co -> throw', async () => {
  const approved = await handlePending('zalo_list_pending_replies', { status: 'approved' });
  assert.ok(approved.replies.length >= 1);
  assert.ok(approved.replies.every((r) => r.status === 'approved'));
  const byThread = await handlePending('zalo_list_pending_replies', { threadId: THREAD, limit: 100 });
  assert.ok(byThread.replies.every((r) => r.thread_id === THREAD));
  await throwsVi(() => handlePending('zalo_claim_pending_reply', { id: 999999, claimBy: 'owner' }), /khong tim thay/);
  await throwsVi(
    () => handlePending('zalo_decide_pending_reply', { id: 999999, decision: 'approved', decidedBy: 'owner' }),
    /khong tim thay/,
  );
  await throwsVi(
    () => handlePending('zalo_list_pending_replies', { status: 'khong-co' }),
    /status khong hop le/,
  );
});

// --- 9. Tool khong biet -> throw ---
await check('9/9 handlePending ten tool la -> throw', async () => {
  await throwsVi(() => handlePending('zalo_khong_co', {}), /cong cu pending khong biet/);
});

console.log(`\n${pass} PASS, ${fail} FAIL${failures.length ? ` — that bai: ${failures.join(', ')}` : ''}`);
console.log(`Kho tam: ${TEMP_DB} (se xoa)`);

// Don dep kho tam.
rmSync(TMPDIR, { recursive: true, force: true });

if (fail > 0) process.exitCode = 1;
