/**
 * Unit test cho bin/kb.mjs (P3.4, dot 3).
 * Chay: node bin/kb.test.mjs  (chi doc file KB, khong goi mang, khong gui that)
 */
import assert from 'node:assert/strict';
import { searchKb, loadKbEntries, normalizeText, maskPii, KB_TOOLS, handleKb } from './kb.mjs';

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
    console.log(`FAIL ${name}: ${err.message}`);
  }
}

// 0. KB nap du 24 muc tu 4 file.
await check('load 24 muc KB', () => {
  const entries = loadKbEntries();
  assert.equal(entries.length, 24);
  const ids = new Set(entries.map((e) => e.id));
  assert.equal(ids.size, 24);
  for (const id of ['KB-T01', 'KB-T08', 'KB-M01', 'KB-M07', 'KB-K01', 'KB-K05', 'KB-Q01', 'KB-Q04']) {
    assert.ok(ids.has(id), `thieu ${id}`);
  }
});

// 1. Tim dung: "thue 2N" -> muc thue 2 ngu dung dau.
await check('tim "thue 2N" tra KB-T02 dung dau', () => {
  const r = searchKb('thuê 2N');
  assert.equal(r.grounded, true);
  assert.ok(r.results.length >= 1);
  assert.equal(r.results[0].id, 'KB-T02');
});

// 2. Tim dung: "Sky Forest" -> muc Sky Forest dung dau.
await check('tim "Sky Forest" tra KB-K02 dung dau', () => {
  const r = searchKb('Sky Forest');
  assert.equal(r.grounded, true);
  assert.equal(r.results[0].id, 'KB-K02');
});

// 3. Tim dung: "gia mua" -> muc mua dung dau.
await check('tim "gia mua" tra muc mua (KB-M) dung dau', () => {
  const r = searchKb('giá mua');
  assert.equal(r.grounded, true);
  assert.ok(r.results[0].id.startsWith('KB-M'), `got ${r.results[0].id}`);
});

// 4. Co dau / khong dau deu khop giong nhau.
await check('co dau va khong dau khop giong nhau', () => {
  const a = searchKb('thuê 2N');
  const b = searchKb('thue 2n');
  assert.equal(a.results[0].id, b.results[0].id);
  assert.equal(normalizeText('Thuê 2N Sky Forest'), 'thue 2n sky forest');
});

// 5. Tim tu khong co -> grounded=false, khong bia dap an.
await check('tu khong co -> grounded=false', () => {
  const r = searchKb('bảo hiểm nhân thọ');
  assert.equal(r.grounded, false);
  assert.equal(r.count, 0);
  assert.deepEqual(r.results, []);
});

// 6. Cau hoi ve coc -> trung muc CHUA XAC MINH (KB-Q02), khong bia so.
await check('hoi coc -> KB-Q02 CHUA XAC MINH', () => {
  const r = searchKb('cọc thuê bao nhiêu tháng');
  assert.equal(r.grounded, true);
  assert.equal(r.results[0].id, 'KB-Q02');
  assert.match(r.results[0].status, /CHƯA XÁC MINH/);
  assert.match(r.results[0].answer, /chưa có căn cứ|không có tin nào/i);
});

// 7. Gioi han limit duoc ton trong.
await check('limit=2 chi tra toi da 2 muc', () => {
  const r = searchKb('thuê', 2);
  assert.ok(r.results.length <= 2);
  assert.equal(r.count, r.results.length);
});

// 8. Query rong bi tu choi (khong tra grounded gia).
await check('query rong throw', () => {
  assert.throws(() => searchKb('   '), /query/);
});

// 9. Khong co PII trong ket qua tra ve.
await check('ket qua khong chua SĐT/email', () => {
  const r = searchKb('thuê 2N', 5);
  const blob = JSON.stringify(r);
  assert.doesNotMatch(blob, /0\d{2,3}[\s.]?\d{3}[\s.]?\d{3,4}/);
  assert.doesNotMatch(blob, /[\w.+-]+@[\w-]+\.[\w.]+/);
  assert.equal(maskPii('lien he 0912345678 hoac a@b.com'), 'lien he [sdt] hoac [email]');
});

// 10. Tool dinh nghia + handleKb di dung duong searchKb.
await check('KB_TOOLS + handleKb', async () => {
  assert.equal(KB_TOOLS.length, 1);
  assert.equal(KB_TOOLS[0].name, 'zalo_search_kb');
  assert.deepEqual(KB_TOOLS[0].inputSchema.required, ['query']);
  const r = await handleKb('zalo_search_kb', { query: 'Onsen' });
  assert.equal(r.grounded, true);
  assert.ok(r.results.some((x) => x.id === 'KB-K03' || x.id === 'KB-T08'));
  await assert.rejects(() => handleKb('khong_co_tool', {}), /khong ton tai/);
});

console.log(`\n${pass} PASS, ${fail} FAIL`);
if (fail > 0) {
  console.log(`FAILURES: ${failures.join(', ')}`);
  process.exit(1);
}
