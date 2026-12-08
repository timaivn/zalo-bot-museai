/**
 * Unit test cho bin/group-tools.mjs (dot nang cap phuong an B, 08/12/2026).
 * Chay: node bin/group-tools.test.mjs  (khong can bridge, khong gui that)
 * Mock bridgeCall ghi lai lenh; mock guard chan nhom chua duyet.
 */
import assert from 'node:assert/strict';
import { GROUP_TOOLS, handleGroupTools } from './group-tools.mjs';

const TESST = '6387627562054942050';
const OTHER_GROUP = '1111111111111111111';
const OWNER = 'owner-uid-1';
const USER_A = '2222222222222222222';
const USER_B = '3333333333333333333';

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

// --- 1. Dinh nghia tool: du 24, ten duy nhat, co confirmed o ham dangerous ---
await check('1. GROUP_TOOLS du 24 tool, ten duy nhat', () => {
  assert.equal(GROUP_TOOLS.length, 24);
  const names = GROUP_TOOLS.map((t) => t.name);
  assert.equal(new Set(names).size, 24);
  for (const t of GROUP_TOOLS) {
    assert.equal(t.name.startsWith('zalo_'), true, t.name);
    assert.equal(typeof t.description, 'string');
    assert.ok(t.description.length > 10, t.name);
    assert.equal(t.inputSchema.type, 'object');
  }
});

await check('2. 14 ham dangerous co truong confirmed trong schema', () => {
  const dangerous = [
    'zalo_change_group_name', 'zalo_add_user_to_group', 'zalo_remove_user_from_group',
    'zalo_add_group_deputy', 'zalo_remove_group_deputy', 'zalo_review_pending_member',
    'zalo_enable_group_link', 'zalo_disable_group_link', 'zalo_create_group',
    'zalo_invite_user_to_groups', 'zalo_join_group_link', 'zalo_lock_poll',
    'zalo_update_profile_bio', 'zalo_update_active_status',
  ];
  assert.equal(dangerous.length, 14);
  for (const name of dangerous) {
    const tool = GROUP_TOOLS.find((t) => t.name === name);
    assert.ok(tool, `thieu tool ${name}`);
    assert.ok(tool.inputSchema.properties.confirmed, `${name} thieu confirmed`);
    assert.ok(tool.inputSchema.required.includes('confirmed'), `${name} confirmed khong required`);
  }
});

// --- 2. Nhom: doi ten / them / xoa / pho nhom ---
await check('3. changeGroupName: dung method + args + confirmed=true', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_change_group_name', { groupId: TESST, name: 'Nhom moi', confirmed: true }, ctx);
  assert.deepEqual(ctx.calls, [['invoke', { method: 'changeGroupName', args: ['Nhom moi', TESST], threadId: TESST, threadType: 1 }, { confirmed: true }]]);
  assert.equal(ctx.guard.calls.length, 1);
});

await check('4. changeGroupName: thieu confirmed thi dung truoc khi goi cau', async () => {
  const ctx = mockCtx();
  await assert.rejects(
    handleGroupTools('zalo_change_group_name', { groupId: TESST, name: 'Nhom moi' }, ctx),
    /confirmed=true/,
  );
  assert.equal(ctx.calls.length, 0);
});

await check('5. addUserToGroup: 1 UID thanh chuoi, nhieu UID thanh mang', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_add_user_to_group', { groupId: TESST, memberIds: USER_A, confirmed: true }, ctx);
  assert.deepEqual(ctx.calls[0][1].args, [USER_A, TESST]);
  await handleGroupTools('zalo_add_user_to_group', { groupId: TESST, memberIds: [USER_A, USER_B], confirmed: true }, ctx);
  assert.deepEqual(ctx.calls[1][1].args, [[USER_A, USER_B], TESST]);
  assert.deepEqual(ctx.calls[1][2], { confirmed: true });
});

await check('6. removeUserFromGroup: nhom ngoai allowlist bi guard chan', async () => {
  const ctx = mockCtx();
  await assert.rejects(
    handleGroupTools('zalo_remove_user_from_group', { groupId: OTHER_GROUP, memberIds: USER_A, confirmed: true }, ctx),
    /group_not_allowed/,
  );
  assert.equal(ctx.calls.length, 0);
});

await check('7. add/remove deputy: dung method, co confirmed', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_add_group_deputy', { groupId: TESST, memberIds: [USER_A], confirmed: true }, ctx);
  assert.equal(ctx.calls[0][1].method, 'addGroupDeputy');
  await handleGroupTools('zalo_remove_group_deputy', { groupId: TESST, memberIds: USER_A, confirmed: true }, ctx);
  assert.equal(ctx.calls[1][1].method, 'removeGroupDeputy');
  assert.deepEqual(ctx.calls[1][2], { confirmed: true });
});

// --- 3. Thanh vien cho duyet + link nhom ---
await check('8. getPendingGroupMembers: doc, khong qua guard', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_get_pending_group_members', { groupId: TESST }, ctx);
  assert.equal(ctx.guard.calls.length, 0);
  assert.deepEqual(ctx.calls, [['invoke', { method: 'getPendingGroupMembers', args: [TESST] }]]);
});

await check('9. reviewPendingMember: approve=false + confirmed', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_review_pending_member', { groupId: TESST, memberIds: USER_A, approve: false, confirmed: true }, ctx);
  assert.deepEqual(ctx.calls[0][1].args, [{ members: USER_A, isApprove: false }, TESST]);
  assert.deepEqual(ctx.calls[0][2], { confirmed: true });
});

await check('10. reviewPendingMember: thieu approve (khong phai boolean) thi loi', async () => {
  const ctx = mockCtx();
  await assert.rejects(
    handleGroupTools('zalo_review_pending_member', { groupId: TESST, memberIds: USER_A, confirmed: true }, ctx),
    /approve phai la boolean/,
  );
  assert.equal(ctx.calls.length, 0);
});

await check('11. enable/disable/get link: dung method', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_enable_group_link', { groupId: TESST, confirmed: true }, ctx);
  assert.equal(ctx.calls[0][1].method, 'enableGroupLink');
  assert.deepEqual(ctx.calls[0][2], { confirmed: true });
  await handleGroupTools('zalo_disable_group_link', { groupId: TESST, confirmed: true }, ctx);
  assert.equal(ctx.calls[1][1].method, 'disableGroupLink');
  await handleGroupTools('zalo_get_group_link_detail', { groupId: TESST }, ctx);
  assert.equal(ctx.calls[2][1].method, 'getGroupLinkDetail');
  assert.equal(ctx.guard.calls.length, 2); // chi 2 lenh enable/disable qua guard
});

// --- 4. Tao nhom / moi nhieu nhom / vao bang link ---
await check('12. createGroup: members + name tuy chon, khong qua guard, co confirmed', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_create_group', { name: 'Nhom test', memberIds: [USER_A, USER_B], confirmed: true }, ctx);
  assert.equal(ctx.guard.calls.length, 0);
  assert.deepEqual(ctx.calls[0][1].args, [{ members: [USER_A, USER_B], name: 'Nhom test' }]);
  assert.deepEqual(ctx.calls[0][2], { confirmed: true });
});

await check('13. createGroup: thieu confirmed thi dung', async () => {
  const ctx = mockCtx();
  await assert.rejects(
    handleGroupTools('zalo_create_group', { memberIds: [USER_A] }, ctx),
    /confirmed=true/,
  );
  assert.equal(ctx.calls.length, 0);
});

await check('14. inviteUserToGroups: guard tung nhom, 1 nhom thanh chuoi', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_invite_user_to_groups', { userId: USER_A, groupIds: [TESST], confirmed: true }, ctx);
  assert.equal(ctx.guard.calls.length, 1);
  assert.deepEqual(ctx.calls[0][1].args, [USER_A, TESST]);
  assert.deepEqual(ctx.calls[0][2], { confirmed: true });
});

await check('15. inviteUserToGroups: 1 nhom ngoai allowlist thi dung ca lenh', async () => {
  const ctx = mockCtx();
  await assert.rejects(
    handleGroupTools('zalo_invite_user_to_groups', { userId: USER_A, groupIds: [TESST, OTHER_GROUP], confirmed: true }, ctx),
    /group_not_allowed/,
  );
  assert.equal(ctx.calls.length, 0);
});

await check('16. joinGroupLink: link + confirmed, khong qua guard', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_join_group_link', { link: 'https://zalo.me/g/abcdef', confirmed: true }, ctx);
  assert.equal(ctx.guard.calls.length, 0);
  assert.deepEqual(ctx.calls[0][1].args, ['https://zalo.me/g/abcdef']);
  assert.deepEqual(ctx.calls[0][2], { confirmed: true });
});

// --- 5. Poll / ghi chu ---
await check('17. lockPoll: pollId so + guard nhom + confirmed', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_lock_poll', { pollId: 123, threadId: TESST, threadType: 1, confirmed: true }, ctx);
  assert.deepEqual(ctx.calls[0][1].args, [123]);
  assert.deepEqual(ctx.calls[0][2], { confirmed: true });
});

await check('18. lockPoll: thieu confirmed thi dung', async () => {
  const ctx = mockCtx();
  await assert.rejects(
    handleGroupTools('zalo_lock_poll', { pollId: 123, threadId: TESST, threadType: 1 }, ctx),
    /confirmed=true/,
  );
  assert.equal(ctx.calls.length, 0);
});

await check('19. addPollOptions: chuoi -> {voted:false, content}, votedOptionIds mac dinh rong', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_add_poll_options', { pollId: 7, options: ['A', 'B'], threadId: TESST, threadType: 1 }, ctx);
  assert.deepEqual(ctx.calls[0][1].args, [{ pollId: 7, options: [{ voted: false, content: 'A' }, { voted: false, content: 'B' }], votedOptionIds: [] }]);
  assert.equal(ctx.calls[0].length, 2); // khong co opts confirmed (khong dangerous)
});

await check('20. createNote: title + pinAct', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_create_note', { groupId: TESST, title: 'Ghi chu test', pinAct: true }, ctx);
  assert.deepEqual(ctx.calls[0][1].args, [{ title: 'Ghi chu test', pinAct: true }, TESST]);
});

// --- 6. Gui: sticker / link / forward / cloud ---
await check('21. sendSticker: dung payload {id, cateId, type}', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_send_sticker', { threadId: TESST, threadType: 1, stickerId: 1, cateId: 2, type: 3 }, ctx);
  assert.deepEqual(ctx.calls[0][1].args, [{ id: 1, cateId: 2, type: 3 }, TESST, 1]);
});

await check('22. sendLink: link khong phai http thi loi, khong goi cau', async () => {
  const ctx = mockCtx();
  await assert.rejects(
    handleGroupTools('zalo_send_link', { threadId: TESST, threadType: 1, link: 'ftp://x' }, ctx),
    /http\/https/,
  );
  assert.equal(ctx.calls.length, 0);
});

await check('23. forwardMessage: guard tung thread dich', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_forward_message', { message: 'hello', threadIds: [TESST], threadType: 1 }, ctx);
  assert.equal(ctx.guard.calls.length, 1);
  assert.deepEqual(ctx.calls[0][1].args, [{ message: 'hello' }, [TESST], 1]);
});

await check('24. forwardMessage: thread dich ngoai allowlist thi dung', async () => {
  const ctx = mockCtx();
  await assert.rejects(
    handleGroupTools('zalo_forward_message', { message: 'hello', threadIds: [OTHER_GROUP], threadType: 1 }, ctx),
    /group_not_allowed/,
  );
  assert.equal(ctx.calls.length, 0);
});

await check('25. getCloudMessage: doc, khong qua guard, isOld thanh options', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_get_cloud_message', { threadId: TESST, lastMsgId: '999', isOld: true }, ctx);
  assert.equal(ctx.guard.calls.length, 0);
  assert.deepEqual(ctx.calls[0][1].args, [TESST, '999', { isOld: true }]);
});

// --- 7. Ho so / ket ban / lich su live ---
await check('26. updateProfileBio + updateActiveStatus: confirmed, khong qua guard', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_update_profile_bio', { status: 'Bio moi', confirmed: true }, ctx);
  assert.deepEqual(ctx.calls[0][1].args, ['Bio moi']);
  assert.deepEqual(ctx.calls[0][2], { confirmed: true });
  await handleGroupTools('zalo_update_active_status', { active: false, confirmed: true }, ctx);
  assert.deepEqual(ctx.calls[1][1].args, [false]);
  assert.equal(ctx.guard.calls.length, 0);
});

await check('27. acceptFriendRequest: guard DM theo userId', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_accept_friend_request', { userId: USER_A }, ctx);
  assert.deepEqual(ctx.guard.calls, [{ actorUid: OWNER, threadId: USER_A, threadType: 0 }]);
  assert.deepEqual(ctx.calls[0][1].args, [USER_A]);
});

await check('28. getGroupChatHistory: count mac dinh 30, cat 1-100', async () => {
  const ctx = mockCtx();
  await handleGroupTools('zalo_get_group_chat_history', { threadId: TESST }, ctx);
  assert.deepEqual(ctx.calls[0][1].args, [TESST, 30]);
  await handleGroupTools('zalo_get_group_chat_history', { threadId: TESST, count: 500 }, ctx);
  assert.deepEqual(ctx.calls[1][1].args, [TESST, 100]);
  assert.equal(ctx.guard.calls.length, 0);
});

await check('29. tool la thi loi ro, khong goi cau', async () => {
  const ctx = mockCtx();
  await assert.rejects(
    handleGroupTools('zalo_khong_co', {}, ctx),
    /khong ton tai/,
  );
  assert.equal(ctx.calls.length, 0);
});

console.log(`\n${pass} PASS, ${fail} FAIL${failures.length ? ` — fail: ${failures.join(', ')}` : ''}`);
if (fail) process.exit(1);
