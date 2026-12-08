/**
 * Unit test cho bin/settings.mjs (P3.9, dot 3).
 * Chay: node bin/settings.test.mjs
 * (chi doc/ghi bang settings trong kho SQLite; KHONG gui tin Zalo.
 *  Test 4 co ghi that 3 key roi khoi phuc ve mac dinh an toan
 *  auto_ai_chat=off, hitl=on, send_file=off trong finally — neu test giua chung fail,
 *  khoi phuc van chay va test cuoi kiem tra lai trang thai cuoi.)
 */
import assert from 'node:assert/strict';
import {
  SETTINGS_TOOLS,
  SETTINGS_DEFAULTS,
  getSetting,
  getAllSettings,
  handleSettings,
} from './settings.mjs';

const OWNER = { ownerUid: 'owner-test' }; // chi kiem tra "co ownerUid"; server that truyen OWNER_UID.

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

// 1. Set gia tri sai -> throw, khong ghi.
await check('set gia tri sai throw', async () => {
  await assert.rejects(
    () => handleSettings('zalo_set_settings', { settings: { auto_ai_chat: 'yes' } }, OWNER),
    /chi nhan on \/ off/,
  );
  await assert.rejects(
    () => handleSettings('zalo_set_settings', { settings: { auto_ai_chat: '' } }, OWNER),
    /chi nhan on \/ off/,
  );
  assert.equal(await getSetting('auto_ai_chat'), 'off');
});

// 2. Set key la -> throw, khong ghi.
await check('set key la throw', async () => {
  await assert.rejects(
    () => handleSettings('zalo_set_settings', { settings: { auto_reply: 'on' } }, OWNER),
    /chi nhan auto_ai_chat, hitl, send_file/,
  );
  await assert.rejects(
    () => handleSettings('zalo_set_settings', { settings: {} }, OWNER),
    /it nhat 1 key/,
  );
});

// 3. Set khong co ownerUid -> throw, kho khong doi.
await check('set khong ownerUid throw', async () => {
  const before = await getSetting('auto_ai_chat');
  await assert.rejects(
    () => handleSettings('zalo_set_settings', { settings: { auto_ai_chat: 'on' } }, {}),
    /chi chu nhan/,
  );
  await assert.rejects(
    () => handleSettings('zalo_set_settings', { settings: { auto_ai_chat: 'on' } }),
    /chi chu nhan/,
  );
  assert.equal(await getSetting('auto_ai_chat'), before);
});

// 4. Get sau set tra dung, roi khoi phuc ve mac dinh.
await check('get sau set tra dung + khoi phuc mac dinh', async () => {
  try {
    const r = await handleSettings(
      'zalo_set_settings',
      { settings: { auto_ai_chat: 'on', hitl: 'off', send_file: 'on' } },
      OWNER,
    );
    assert.equal(r.settings.auto_ai_chat, 'on');
    assert.equal(r.settings.hitl, 'off');
    assert.equal(r.settings.send_file, 'on');
    assert.equal(await getSetting('auto_ai_chat'), 'on');
    assert.equal(await getSetting('hitl'), 'off');
    assert.equal(await getSetting('send_file'), 'on');
  } finally {
    await handleSettings(
      'zalo_set_settings',
      { settings: { auto_ai_chat: 'off', hitl: 'on', send_file: 'off' } },
      OWNER,
    );
  }
  assert.equal(await getSetting('auto_ai_chat'), 'off');
  assert.equal(await getSetting('hitl'), 'on');
  assert.equal(await getSetting('send_file'), 'off');
});

// 5. getSetting mac dinh khi key chua co (query gia tra [] — khong cham kho that).
await check('getSetting mac dinh khi key chua co', async () => {
  const fakeQuery = async () => [];
  assert.equal(await getSetting('auto_ai_chat', undefined, { query: fakeQuery }), 'off');
  assert.equal(await getSetting('hitl', undefined, { query: fakeQuery }), 'on');
  assert.equal(await getSetting('send_file', undefined, { query: fakeQuery }), 'off');
  assert.equal(await getSetting('auto_ai_chat', 'on', { query: fakeQuery }), 'on');
});

// 6. getSetting doc dung tu kho that (sau khoi phuc test 4).
await check('getSetting doc dung tu kho that', async () => {
  assert.equal(await getSetting('auto_ai_chat'), SETTINGS_DEFAULTS.auto_ai_chat);
  assert.equal(await getSetting('hitl'), SETTINGS_DEFAULTS.hitl);
  assert.equal(await getSetting('send_file'), SETTINGS_DEFAULTS.send_file);
  const all = await getAllSettings();
  assert.deepEqual(all.settings, { auto_ai_chat: 'off', hitl: 'on', send_file: 'off' });
  // Test 4 da ghi ca 3 key (roi khoi phuc ve mac dinh) nen ca 3 deu stored=true.
  assert.deepEqual(all.stored, { auto_ai_chat: true, hitl: true, send_file: true });
});

// 7. Dinh nghia tool + handler.
await check('SETTINGS_TOOLS + handleSettings', async () => {
  assert.equal(SETTINGS_TOOLS.length, 2);
  assert.deepEqual(
    SETTINGS_TOOLS.map((t) => t.name),
    ['zalo_get_settings', 'zalo_set_settings'],
  );
  assert.deepEqual(SETTINGS_TOOLS[1].inputSchema.required, ['settings']);
  const one = await handleSettings('zalo_get_settings', { key: 'hitl' });
  assert.equal(one.key, 'hitl');
  assert.equal(one.value, 'on');
  assert.equal(one.stored, true);
  const all = await handleSettings('zalo_get_settings', {});
  assert.deepEqual(all.settings, { auto_ai_chat: 'off', hitl: 'on', send_file: 'off' });
  await assert.rejects(() => handleSettings('khong_co_tool', {}), /khong ton tai/);
  await assert.rejects(
    () => handleSettings('zalo_get_settings', { key: 'la' }),
    /chi nhan auto_ai_chat, hitl, send_file/,
  );
});

// 8. Trang thai cuoi: mac dinh an toan (phong test 4 khoi phuc that bai giua chung).
await check('trang thai cuoi = mac dinh an toan', async () => {
  const all = await getAllSettings();
  assert.deepEqual(all.settings, { auto_ai_chat: 'off', hitl: 'on', send_file: 'off' });
});

console.log(`\n${pass} PASS, ${fail} FAIL`);
if (fail > 0) {
  console.log(`FAILURES: ${failures.join(', ')}`);
  process.exit(1);
}
