/**
 * Unit test cho bin/guard.mjs — lớp chặn gửi (P1).
 * Chay: node bin/guard.test.mjs  (khong can bridge, khong gui that)
 *
 * Bao gom: owner-only, allowlist nhom mac dinh (chi Tesst), gia tri
 * dac biet '*' mo het moi nhom (phuong an B, duyet 08/12/2026), DM mo
 * mac dinh, nhip gui + chong nhan don.
 */
import assert from 'node:assert/strict';
import { createSendGuard } from './guard.mjs';

const OWNER = '2088546667138932795';
const TESST = '6387627562054942050';
const LA = '1234567890123456789';

let pass = 0;
let fail = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`PASS ${name}`);
  } catch (e) {
    fail += 1;
    failures.push(name);
    console.log(`FAIL ${name} -> ${e.message}`);
  }
}

function throwsGuard(fn, code) {
  assert.throws(fn, (e) => String(e.message).startsWith(`guard: ${code}`));
}

// --- allowlist '*' (phuong an B, 08/12/2026) ---
const gStar = createSendGuard({ ownerUid: OWNER, groupAllowlist: new Set(['*']) });
check("'*': nhom la bat ky duoc gui", () => {
  assert.equal(gStar.assertSendAllowed({ actorUid: OWNER, threadId: LA, threadType: 1 }).allowed, true);
});
check("'*': nhom Tesst duoc gui", () => {
  assert.equal(gStar.assertSendAllowed({ actorUid: OWNER, threadId: TESST, threadType: 1 }).allowed, true);
});
check("'*': DM duoc gui", () => {
  assert.equal(gStar.assertSendAllowed({ actorUid: OWNER, threadId: LA, threadType: 0 }).allowed, true);
});
check("'*': nguoi khac van bi chan (not_owner)", () => {
  throwsGuard(() => gStar.assertSendAllowed({ actorUid: '111', threadId: LA, threadType: 1 }), 'not_owner');
});

// --- allowlist chi Tesst (mac dinh cu) ---
const gTesst = createSendGuard({ ownerUid: OWNER, groupAllowlist: new Set([TESST]) });
check('Tesst-only: nhom la bi chan (group_not_allowed)', () => {
  throwsGuard(() => gTesst.assertSendAllowed({ actorUid: OWNER, threadId: LA, threadType: 1 }), 'group_not_allowed');
});
check('Tesst-only: nhom Tesst duoc gui', () => {
  assert.equal(gTesst.assertSendAllowed({ actorUid: OWNER, threadId: TESST, threadType: 1 }).allowed, true);
});

// --- DM: mac dinh mo het (dmAllowlist null), siet lai thi chan ---
const gDmOpen = createSendGuard({ ownerUid: OWNER, groupAllowlist: new Set([TESST]) });
check('DM mac dinh: DM la duoc gui', () => {
  assert.equal(gDmOpen.assertSendAllowed({ actorUid: OWNER, threadId: LA, threadType: 0 }).allowed, true);
});
const gDmClosed = createSendGuard({
  ownerUid: OWNER,
  groupAllowlist: new Set([TESST]),
  dmAllowlist: new Set([TESST]),
});
check('DM siet: DM ngoai danh sach bi chan (dm_not_allowed)', () => {
  throwsGuard(() => gDmClosed.assertSendAllowed({ actorUid: OWNER, threadId: LA, threadType: 0 }), 'dm_not_allowed');
});

// --- nhip gui: het burst thi rate_limited (dung clock gia de khong doi that) ---
let fakeNow = 1_000_000;
const gRate = createSendGuard({
  ownerUid: OWNER,
  groupAllowlist: new Set(['*']),
  now: () => fakeNow,
});
check('nhip: 5 tin burst dau qua, tin thu 6 bi rate_limited', () => {
  for (let i = 0; i < 5; i += 1) {
    gRate.assertSendAllowed({ actorUid: OWNER, threadId: TESST, threadType: 1 });
  }
  throwsGuard(() => gRate.assertSendAllowed({ actorUid: OWNER, threadId: TESST, threadType: 1 }), 'rate_limited');
});

console.log(`\n${pass} PASS, ${fail} FAIL`);
if (failures.length) console.log(`FAILURES: ${failures.join(', ')}`);
process.exit(fail ? 1 : 0);
