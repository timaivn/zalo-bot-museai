/**
 * Unit test cho bin/send-file.mjs — tool gui file/anh + cong tac send_file.
 * Chay: node bin/send-file.test.mjs
 * (khong can bridge, khong gui tin Zalo that: bridgeCall/guard/context
 *  deu la mock; chi tao tep tam trong /tmp roi xoa.)
 */
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import {
  SEND_FILE_FLAG, MAX_IMAGE_BYTES, MAX_FILE_BYTES, SEND_FILE_TIMEOUT_MS,
  detectFileKind, validateSendFilePath, validateSendFileRealPath,
  checkFileSize, isSendFileEnabled, assertSendFileEnabled,
  handleSendFile, SEND_FILE_TOOLS,
} from './send-file.mjs';
import { SETTINGS_KEYS, SETTINGS_DEFAULTS } from './settings.mjs';

const WS = join(homedir(), 'workspace');
const TMP = tmpdir();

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

function mockCtx(over = {}) {
  const calls = [];
  return {
    calls,
    bridgeCall: async (type, fields, opts) => { calls.push(['bridge', type, fields, opts]); return { ok: true }; },
    guard: { assertSendAllowed: () => { calls.push(['guard']); } },
    ownerUid: '2088546667138932795',
    assertContextRead: async () => { calls.push(['context']); },
    getSetting: async () => 'on',
    workspaceDir: WS,
    tmpDir: TMP,
    ...over,
  };
}

// 1. Cong tac co trong settings, mac dinh TAT.
await check('cong tac send_file trong SETTINGS_KEYS, mac dinh off', async () => {
  assert.equal(SEND_FILE_FLAG, 'send_file');
  assert.ok(SETTINGS_KEYS.includes('send_file'));
  assert.equal(SETTINGS_DEFAULTS.send_file, 'off');
});

// 2. Khai bao tool dung ten + tham so bat buoc.
await check('SEND_FILE_TOOLS: 1 tool zalo_send_file, du tham so', async () => {
  assert.equal(SEND_FILE_TOOLS.length, 1);
  assert.equal(SEND_FILE_TOOLS[0].name, 'zalo_send_file');
  assert.deepEqual(SEND_FILE_TOOLS[0].inputSchema.required, ['file', 'threadId', 'threadType']);
});

// 3. Nhan dang loai tep theo duoi.
await check('detectFileKind: anh/video/file', async () => {
  for (const e of ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.heic', '.JPG']) {
    assert.equal(detectFileKind(e), 'image', e);
  }
  for (const e of ['.mp4', '.mov', '.m4v', '.avi', '.mkv', '.webm']) {
    assert.equal(detectFileKind(e), 'video', e);
  }
  for (const e of ['.pdf', '.docx', '.xlsx', '.zip', '.txt', '']) {
    assert.equal(detectFileKind(e), 'file', e);
  }
});

// 4. Duong dan hop le: ~/workspace + /tmp; ngoai root + duong dan tuong doi bi chan.
await check('validateSendFilePath: ~/workspace + /tmp ok, ngoai root chan', async () => {
  assert.ok(validateSendFilePath('~/workspace/bao-cao.pdf', { workspaceDir: WS, tmpDir: TMP }).endsWith('bao-cao.pdf'));
  assert.ok(validateSendFilePath('/tmp/anh.jpg', { workspaceDir: WS, tmpDir: TMP }).endsWith('anh.jpg'));
  assert.throws(() => validateSendFilePath('/etc/passwd', { workspaceDir: WS, tmpDir: TMP }), /chi gui tep trong/);
  assert.throws(() => validateSendFilePath('tuong-doi.pdf', { workspaceDir: WS, tmpDir: TMP }), /duong dan tuyet doi/);
  assert.throws(() => validateSendFilePath('~/workspace/../.env', { workspaceDir: WS, tmpDir: TMP }), /chi gui tep trong|khong gui tep/);
  assert.throws(() => validateSendFilePath('', { workspaceDir: WS, tmpDir: TMP }), /thieu file/);
});

// 5. Chan file nhay cam.
await check('validateSendFilePath: chan .env/session/sqlite/ssh/credentials/pem/key', async () => {
  const bad = [
    '~/workspace/.env', '~/workspace/.env.local', '~/workspace/session.json',
    '~/workspace/data.sqlite', '~/workspace/data.sqlite-wal', '~/workspace/data.sqlite-shm',
    '~/workspace/.ssh/id_ed25519', '~/workspace/credentials.json', '~/workspace/my-credentials.txt',
    '~/workspace/khoa.pem', '~/workspace/khoa.key',
  ];
  for (const p of bad) {
    assert.throws(() => validateSendFilePath(p, { workspaceDir: WS, tmpDir: TMP }), /khong gui tep/, p);
  }
  // ~/.ssh nam ngoai ~/workspace — bi chan ngay o buoc kiem root (van la chan, chi khac cau loi).
  assert.throws(() => validateSendFilePath('~/.ssh/id_ed25519', { workspaceDir: WS, tmpDir: TMP }), /chi gui tep trong/);
});

// 6. Symlink thoat ra ngoai bi chan o buoc realpath.
await check('validateSendFileRealPath: symlink ra ngoai chan, symlink trong cho phep', async () => {
  const d = await mkdtemp(join(TMP, 'zd-sendfile-link-'));
  try {
    const outside = '/etc/passwd';
    await symlink(outside, join(d, 'link-ra-ngoai'));
    assert.throws(
      () => validateSendFileRealPath(outside, { workspaceDir: WS, tmpDir: TMP }),
      /ngoai ~\/workspace/,
    );
    const inside = join(d, 'tep-that.txt');
    await writeFile(inside, 'x');
    assert.equal(validateSendFileRealPath(inside, { workspaceDir: WS, tmpDir: TMP }), inside);
  } finally {
    await rm(d, { recursive: true, force: true });
  }
});

// 7. Gioi han kich thuoc cua adapter.
await check('checkFileSize: anh 20MB, file/video 100MB', async () => {
  assert.equal(checkFileSize('image', MAX_IMAGE_BYTES), true);
  assert.throws(() => checkFileSize('image', MAX_IMAGE_BYTES + 1), /qua lon/);
  assert.equal(checkFileSize('video', MAX_FILE_BYTES), true);
  assert.throws(() => checkFileSize('video', MAX_FILE_BYTES + 1), /qua lon/);
  assert.equal(checkFileSize('file', MAX_FILE_BYTES), true);
  assert.throws(() => checkFileSize('file', MAX_FILE_BYTES + 1), /qua lon/);
});

// 8. Cong tac: off/mac dinh thi chan, on thi qua.
await check('assertSendFileEnabled: off/thieu thi throw, on thi qua', async () => {
  await assert.rejects(() => assertSendFileEnabled({ getSetting: async () => 'off' }), /dang TAT/);
  await assert.rejects(() => assertSendFileEnabled({ getSetting: async () => undefined }), /dang TAT/);
  assert.equal(await isSendFileEnabled({ getSetting: async () => 'off' }), false);
  assert.equal(await isSendFileEnabled({ getSetting: async () => 'on' }), true);
  await assertSendFileEnabled({ getSetting: async () => 'on' });
});

// 9. Duong hanh phuc: 1 lenh invoke sendMessage, caption kem, dung thu tu P3.2 -> guard -> bridge.
await check('handleSendFile: gui dung 1 lenh invoke sendMessage kem caption', async () => {
  const d = await mkdtemp(join(TMP, 'zd-sendfile-ok-'));
  try {
    const f = join(d, 'bao-cao.pdf');
    await writeFile(f, 'hello');
    const ctx = mockCtx();
    const r = await handleSendFile('zalo_send_file', { file: f, caption: 'chao', threadId: '123', threadType: 1 }, ctx);
    assert.equal(r.file, f);
    assert.equal(r.kind, 'file');
    assert.equal(r.size_bytes, 5);
    assert.equal(ctx.calls.filter((c) => c[0] === 'bridge').length, 1);
    const [, type, fields] = ctx.calls.find((c) => c[0] === 'bridge');
    assert.equal(type, 'invoke');
    assert.equal(fields.method, 'sendMessage');
    assert.deepEqual(fields.args, [{ msg: 'chao', attachments: [f] }, '123', 1]);
    const order = ctx.calls.map((c) => c[0]);
    assert.ok(order.indexOf('context') < order.indexOf('guard'), 'P3.2 truoc guard');
    assert.ok(order.indexOf('guard') < order.indexOf('bridge'), 'guard truoc bridge');
  } finally {
    await rm(d, { recursive: true, force: true });
  }
});

// 10. Cong tac TAT thi khong goi bridge.
await check('handleSendFile: cong tac TAT thi khong goi bridge', async () => {
  const ctx = mockCtx({ getSetting: async () => 'off' });
  await assert.rejects(
    () => handleSendFile('zalo_send_file', { file: '/tmp/a.pdf', threadId: '123', threadType: 0 }, ctx),
    /dang TAT/,
  );
  assert.equal(ctx.calls.filter((c) => c[0] === 'bridge').length, 0);
});

// 11. P3.2 chan thi khong goi guard/bridge.
await check('handleSendFile: P3.2 chan thi khong goi guard/bridge', async () => {
  const ctx = mockCtx({ assertContextRead: async () => { throw new Error('guard: context_not_read'); } });
  await assert.rejects(
    () => handleSendFile('zalo_send_file', { file: '/tmp/a.pdf', threadId: '123', threadType: 0 }, ctx),
    /context_not_read/,
  );
  assert.equal(ctx.calls.filter((c) => c[0] === 'guard').length, 0);
  assert.equal(ctx.calls.filter((c) => c[0] === 'bridge').length, 0);
});

// 12. Tep khong ton tai / khong phai tep thuong.
await check('handleSendFile: tep khong ton tai thi loi, khong goi bridge', async () => {
  const ctx = mockCtx();
  await assert.rejects(
    () => handleSendFile('zalo_send_file', { file: '/tmp/khong-co-zzz.pdf', threadId: '123', threadType: 0 }, ctx),
    /khong thay tep/,
  );
  assert.equal(ctx.calls.filter((c) => c[0] === 'bridge').length, 0);
});

// 13. Tep qua lon (stat mock — khong can tao tep 20MB that).
await check('handleSendFile: anh qua 20MB thi loi truoc khi goi bridge', async () => {
  const ctx = mockCtx({
    stat: async () => ({ isFile: () => true, size: MAX_IMAGE_BYTES + 1 }),
    realpath: async (p) => p,
  });
  await assert.rejects(
    () => handleSendFile('zalo_send_file', { file: '/tmp/anh-lon.jpg', threadId: '123', threadType: 0 }, ctx),
    /qua lon/,
  );
  assert.equal(ctx.calls.filter((c) => c[0] === 'bridge').length, 0);
});

// 14. Anh .jpg duoc nhan dang kind=image.
await check('handleSendFile: anh .jpg tra kind=image', async () => {
  const d = await mkdtemp(join(TMP, 'zd-sendfile-img-'));
  try {
    const f = join(d, 'anh.jpg');
    await writeFile(f, 'x');
    const ctx = mockCtx();
    const r = await handleSendFile('zalo_send_file', { file: f, threadId: '123', threadType: 0 }, ctx);
    assert.equal(r.kind, 'image');
  } finally {
    await rm(d, { recursive: true, force: true });
  }
});

// 15. Hotfix 08/12/2026: lenh gui file duoc timeout rieng 180s (mac dinh
// bridgeCall chi 60s — lan gui 13:02 that bai vi het 60s khi file chua
// tai xong); ket qua tra ve co invoke_ms de chan doan.
await check('handleSendFile: timeout rieng 180s + tra invoke_ms', async () => {
  assert.equal(SEND_FILE_TIMEOUT_MS, 180_000);
  const d = await mkdtemp(join(TMP, 'zd-sendfile-timeout-'));
  try {
    const f = join(d, 'bao-cao.pdf');
    await writeFile(f, 'hello');
    const ctx = mockCtx();
    const r = await handleSendFile('zalo_send_file', { file: f, caption: 'chao', threadId: '123', threadType: 1 }, ctx);
    const [, , , opts] = ctx.calls.find((c) => c[0] === 'bridge');
    assert.deepEqual(opts, { timeoutMs: 180_000 });
    assert.equal(typeof r.invoke_ms, 'number');
    assert.ok(r.invoke_ms >= 0);
  } finally {
    await rm(d, { recursive: true, force: true });
  }
});

console.log(`\nsend-file: ${pass} PASS, ${fail} FAIL`);
if (fail) {
  console.log(`FAILURES: ${failures.join(', ')}`);
  process.exit(1);
}
