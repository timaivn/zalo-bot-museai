/**
 * Unit test cho bin/interactions.mjs (P2.1 / P2.2 / P2.3).
 * Chay: node bin/interactions.test.mjs  (khong can bridge, khong gui that)
 * Mock bridgeCall ghi lai lenh; mock guard chan nhom chua duyet.
 * Them 1 test guard that (createSendGuard tu guard.mjs).
 */
import assert from 'node:assert/strict';
import {
  INTERACTION_TOOLS,
  handleInteraction,
  buildQuote,
  applyMention,
  resolveMention,
  resolveReactionIcon,
  REACTION_ICONS,
} from './interactions.mjs';
import { createSendGuard } from './guard.mjs';

const TESST = '6387627562054942050';
const OWNER = 'owner-uid-1';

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

function mockCtx() {
  const calls = [];
  const bridgeCall = async (type, fields, opts) => {
    calls.push(opts === undefined ? [type, fields] : [type, fields, opts]);
    return { mockOk: true };
  };
  const guard = {
    calls: [],
    assertSendAllowed({ actorUid, threadId, threadType }) {
      this.calls.push({ actorUid, threadId, threadType });
      if (actorUid !== OWNER) throw new Error('guard: not_owner');
      if (threadType === 1 && threadId !== TESST) {
        throw new Error('guard: group_not_allowed — nhom chua duyet gui');
      }
      return { allowed: true };
    },
  };
  return { calls, bridgeCall, guard, ownerUid: OWNER };
}

const RAW_MSG = {
  msgId: '1001',
  cliMsgId: '2002',
  uidFrom: 'user-1',
  idTo: TESST,
  msgType: '1',
  st: 0,
  at: 0,
  cmd: 0,
  ts: 1762766400000,
};

// --- P2.1: 4 mau bat buoc ---
await check('1/4 buildQuote DM', () => {
  const q = buildQuote({ msgId: '111', cliMsgId: '222', uidFrom: '999', content: 'hello', msgType: 1, ts: 1700000000000 });
  assert.deepEqual(Object.keys(q).sort(), ['cliMsgId', 'content', 'msgId', 'msgType', 'propertyExt', 'ts', 'ttl', 'uidFrom']);
  assert.equal(q.msgType, 1);
  assert.equal(q.uidFrom, '999');
  assert.equal(q.content, 'hello');
  assert.equal(q.ttl, 0);
});

await check('2/4 buildQuote nhom (fromId/rawContent/rawMsgType)', () => {
  const q = buildQuote({ msgId: '333', fromId: '777', rawContent: 'chao nhom', rawMsgType: 3, timestamp: 1700000000001 });
  assert.equal(q.uidFrom, '777');
  assert.equal(q.content, 'chao nhom');
  assert.equal(q.msgType, 3);
  assert.equal(q.ts, 1700000000001);
  assert.equal(q.cliMsgId, '333');
});

await check('3/4 applyMention tag dung UID', () => {
  const r = applyMention('chao moi nguoi', { senderId: '123', senderName: 'Thanh Hiếu' });
  assert.equal(r.msg, '@Thanh Hiếu chao moi nguoi');
  assert.deepEqual(r.mentions, [{ pos: 0, uid: '123', len: [...'@Thanh Hiếu '].length }]);
  assert.equal(r.mentions[0].len, 12); // '@' + 'Thanh Hiếu'(10 code point) + ' '
});

await check('4/4 ten trung -> canh bao, khong tag', () => {
  const r = resolveMention('xin chao', {
    name: 'Thanh Hiếu',
    matches: [{ uid: '1', name: 'Thanh Hiếu' }, { uid: '2', name: 'Thanh Hiếu' }],
  });
  assert.equal(r.text, 'xin chao');
  assert.equal(r.mentions, undefined);
  assert.match(r.warning, /trung ten/);
});

// --- P2.1 bo sung ---
await check('buildQuote thieu id -> undefined (gui khong quote)', () => {
  assert.equal(buildQuote(null), undefined);
  assert.equal(buildQuote({}), undefined);
  assert.equal(buildQuote({ content: 'x' }), undefined);
});

await check('applyMention go "@Ten" thua model da viet', () => {
  const r = applyMention('@Thanh Hiếu chao nhe', { senderId: '123', senderName: 'Thanh Hiếu' });
  assert.equal(r.msg, '@Thanh Hiếu chao nhe');
  assert.equal(r.mentions.length, 1);
});

await check('applyMention thieu uid -> giu nguyen text, khong tag', () => {
  const r = applyMention('chao', { senderId: '', senderName: 'Thanh Hiếu' });
  assert.equal(r.msg, 'chao');
  assert.equal(r.mentions, undefined);
});

await check('resolveMention {uid,name} -> tag; {name} khong uid -> throw', () => {
  const ok = resolveMention('hi', { uid: '5', name: 'An' });
  assert.equal(ok.msg, '@An hi');
  assert.throws(() => resolveMention('hi', { name: 'An' }), /thieu UID/);
  const one = resolveMention('hi', { name: 'An', matches: [{ uid: '9', name: 'An' }] });
  assert.equal(one.msg, '@An hi');
  assert.equal(one.mentions[0].uid, '9');
});

await check('reaction icons khop zca-js (55 muc)', async () => {
  const { readFileSync } = await import('node:fs');
  const d = readFileSync(new URL('../../../tools/repos/2anh-zalo-bot/node_modules/zca-js/dist/models/Reaction.d.ts', import.meta.url), 'utf8');
  const zca = Object.fromEntries([...d.matchAll(/(\w+)\s*=\s*"([^"]*)"/g)].map((m) => [m[1], m[2]]));
  assert.equal(Object.keys(zca).length, 55);
  assert.equal(Object.keys(REACTION_ICONS).length, 55);
  for (const [k, v] of Object.entries(zca)) assert.equal(REACTION_ICONS[k], v, `icon ${k}`);
  assert.equal(resolveReactionIcon('HEART'), '/-heart');
  assert.equal(resolveReactionIcon('heart'), '/-heart');
  assert.equal(resolveReactionIcon('/-heart'), '/-heart');
  assert.throws(() => resolveReactionIcon('KHONG_CO'), /khong biet/);
});

// --- P2.2 / P2.3: handleInteraction voi mock ---
await check('typing -> bridge typing dung fields', async () => {
  const c = mockCtx();
  await handleInteraction('zalo_send_typing', { threadId: TESST, threadType: 1 }, c);
  assert.deepEqual(c.calls, [['typing', { threadId: TESST, threadType: 1 }]]);
});

await check('seen -> bridge seen, message tho truyen nguyen', async () => {
  const c = mockCtx();
  await handleInteraction('zalo_send_seen', { threadId: TESST, threadType: 1, message: RAW_MSG }, c);
  assert.deepEqual(c.calls, [['seen', { threadId: TESST, threadType: 1, message: RAW_MSG }]]);
  await assert.rejects(
    handleInteraction('zalo_send_seen', { threadId: TESST, threadType: 1, message: { msgId: '1' } }, mockCtx()),
    /thieu truong/,
  );
});

await check('reaction HEART -> icon /-heart, cliMsgId mac dinh = msgId', async () => {
  const c = mockCtx();
  await handleInteraction('zalo_add_reaction', { threadId: TESST, threadType: 1, msgId: 'm1', icon: 'HEART' }, c);
  assert.deepEqual(c.calls, [['reaction', { icon: '/-heart', msgId: 'm1', cliMsgId: 'm1', threadId: TESST, threadType: 1 }]]);
});

await check('pin -> invoke setPinnedConversations, kem confirmed', async () => {
  const c = mockCtx();
  await handleInteraction('zalo_pin_conversation', { threadId: TESST, threadType: 1, pinned: true, confirmed: true }, c);
  assert.deepEqual(c.calls, [['invoke', { method: 'setPinnedConversations', args: [true, TESST, 1], threadId: TESST, threadType: 1 }, { confirmed: true }]]);
  await assert.rejects(
    handleInteraction('zalo_pin_conversation', { threadId: TESST, threadType: 1, pinned: true }, mockCtx()),
    /xac nhan ro rang/,
  );
});

await check('mute mac dinh + unmute + duration 4h, kem confirmed', async () => {
  const c1 = mockCtx();
  await handleInteraction('zalo_set_mute', { threadId: TESST, threadType: 1, confirmed: true }, c1);
  assert.deepEqual(c1.calls[0][1].args, [{ action: 1 }, TESST, 1]);
  assert.deepEqual(c1.calls[0][2], { confirmed: true });
  const c2 = mockCtx();
  await handleInteraction('zalo_set_mute', { threadId: TESST, threadType: 1, muted: false, confirmed: true }, c2);
  assert.deepEqual(c2.calls[0][1].args, [{ action: 3 }, TESST, 1]);
  const c3 = mockCtx();
  await handleInteraction('zalo_set_mute', { threadId: TESST, threadType: 1, duration: '4h', confirmed: true }, c3);
  assert.deepEqual(c3.calls[0][1].args, [{ action: 1, duration: 14400 }, TESST, 1]);
  await assert.rejects(
    handleInteraction('zalo_set_mute', { threadId: TESST, threadType: 1 }, mockCtx()),
    /xac nhan ro rang/,
  );
});

await check('create_reminder -> invoke createReminder dung shape', async () => {
  const c = mockCtx();
  await handleInteraction('zalo_create_reminder', {
    threadId: 'user-1', threadType: 0, title: 'Hop 9h', emoji: '⏰', startTime: 1762766400000, repeat: 'daily',
  }, c);
  assert.deepEqual(c.calls, [['invoke', {
    method: 'createReminder',
    args: [{ title: 'Hop 9h', emoji: '⏰', startTime: 1762766400000, repeat: 1 }, 'user-1', 0],
    threadId: 'user-1', threadType: 0,
  }]]);
});

await check('list_reminders -> invoke getListReminder (page/count mac dinh)', async () => {
  const c = mockCtx();
  await handleInteraction('zalo_list_reminders', { threadId: TESST, threadType: 1 }, c);
  assert.deepEqual(c.calls, [['invoke', {
    method: 'getListReminder', args: [{ page: 1, count: 20 }, TESST, 1], threadId: TESST, threadType: 1,
  }]]);
});

await check('remove_reminder -> invoke removeReminder', async () => {
  const c = mockCtx();
  await handleInteraction('zalo_remove_reminder', { threadId: TESST, threadType: 1, reminderId: 'r1' }, c);
  assert.deepEqual(c.calls, [['invoke', {
    method: 'removeReminder', args: ['r1', TESST, 1], threadId: TESST, threadType: 1,
  }]]);
});

await check('create_poll -> invoke createPoll (groupId, khong threadType xuong zca-js)', async () => {
  const c = mockCtx();
  await handleInteraction('zalo_create_poll', {
    groupId: TESST, question: 'Danh chieu nay o dau?', options: ['Rung Co', 'Tay Ho'], expiredTime: 0, allowMultiChoices: true,
  }, c);
  assert.deepEqual(c.calls, [['invoke', {
    method: 'createPoll',
    args: [{ question: 'Danh chieu nay o dau?', options: ['Rung Co', 'Tay Ho'], expiredTime: 0, allowMultiChoices: true }, TESST],
    threadId: TESST, threadType: 1,
  }]]);
  await assert.rejects(
    handleInteraction('zalo_create_poll', { groupId: TESST, question: 'Q?', options: ['chi 1'] }, mockCtx()),
    /it nhat 2 lua chon/,
  );
});

await check('vote_poll + get_poll -> invoke votePoll/getPollDetail (pollId so)', async () => {
  const c = mockCtx();
  await handleInteraction('zalo_vote_poll', { pollId: 123, optionIds: 5, threadId: TESST, threadType: 1 }, c);
  assert.deepEqual(c.calls[0], ['invoke', { method: 'votePoll', args: [123, [5]], threadId: TESST, threadType: 1 }]);
  await handleInteraction('zalo_get_poll', { pollId: '123', threadId: TESST, threadType: 1 }, c);
  assert.deepEqual(c.calls[1], ['invoke', { method: 'getPollDetail', args: [123], threadId: TESST, threadType: 1 }]);
});

await check('guard chan nhom chua duyet (bridge KHONG duoc goi)', async () => {
  const c = mockCtx();
  await assert.rejects(
    handleInteraction('zalo_send_typing', { threadId: '999999', threadType: 1 }, c),
    /group_not_allowed/,
  );
  assert.equal(c.calls.length, 0, 'bridge khong duoc goi khi guard chan');
});

await check('guard that (createSendGuard): Tesst qua, nhom la bi chan', () => {
  const g = createSendGuard({ ownerUid: OWNER, groupAllowlist: new Set([TESST]) });
  assert.equal(g.assertSendAllowed({ actorUid: OWNER, threadId: TESST, threadType: 1 }).allowed, true);
  assert.throws(
    () => g.assertSendAllowed({ actorUid: OWNER, threadId: '999999', threadType: 1 }),
    /group_not_allowed/,
  );
});

await check('INTERACTION_TOOLS: dung 12 tool, co inputSchema', () => {
  assert.equal(INTERACTION_TOOLS.length, 12);
  const names = INTERACTION_TOOLS.map((t) => t.name).sort();
  assert.deepEqual(names, [
    'zalo_add_reaction', 'zalo_create_poll', 'zalo_create_reminder', 'zalo_get_poll',
    'zalo_list_reminders', 'zalo_pin_conversation', 'zalo_remove_reminder', 'zalo_send_friend_request',
    'zalo_send_seen', 'zalo_send_typing', 'zalo_set_mute', 'zalo_vote_poll',
  ].sort());
  for (const t of INTERACTION_TOOLS) assert.equal(typeof t.inputSchema, 'object', t.name);
});

await check('send_friend_request -> invoke sendFriendRequest (message, userId), guard DM', async () => {
  const c = mockCtx();
  await handleInteraction('zalo_send_friend_request', { userId: '3178753240569098714', message: 'Chao ban, minh ket ban nhe!' }, c);
  assert.deepEqual(c.calls, [['invoke', {
    method: 'sendFriendRequest',
    args: ['Chao ban, minh ket ban nhe!', '3178753240569098714'],
    threadId: '3178753240569098714', threadType: 0,
  }]]);
  assert.deepEqual(c.guard.calls, [{ actorUid: OWNER, threadId: '3178753240569098714', threadType: 0 }]);
  await assert.rejects(
    handleInteraction('zalo_send_friend_request', { message: 'hi' }, mockCtx()),
    /thieu userId/,
  );
});

await check('tool la -> throw', async () => {
  await assert.rejects(handleInteraction('zalo_khong_co', {}, mockCtx()), /khong ton tai/);
});

console.log(`\n${pass} PASS, ${fail} FAIL${fail ? ` — hong: ${failures.join(', ')}` : ''}`);
process.exit(fail ? 1 : 0);
