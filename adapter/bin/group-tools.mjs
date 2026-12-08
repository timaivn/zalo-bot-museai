/**
 * group-tools.mjs — dot nang cap phuong an B (08/12/2026): 24 tool tang 1.
 *
 * Module moi, khong sua server.mjs / client.py / guard.mjs ngoai wiring
 * (import + spread GROUP_TOOLS + case runTool + ALLOWED_TOOLS) — giong
 * cach interactions.mjs (P2.1/P2.2/P2.3) da lam.
 *
 * Xac minh method truoc khi viet (08/12/2026, doc code that, khong doan):
 * - hermes-bridge.js ALLOWED_METHODS (:129-153) co du 24 ham can dung.
 *   Khong tool nao BLOCKED, khong can mo them method o cau noi.
 * - zalo-policy.js:
 *   - DANGEROUS_METHODS (can auth.confirmed === true, khong thi tra
 *     confirmation_required): changeGroupName, addUserToGroup,
 *     removeUserFromGroup, addGroupDeputy, removeGroupDeputy,
 *     reviewPendingMemberRequest, enableGroupLink, disableGroupLink,
 *     createGroup, inviteUserToGroups, joinGroupLink, updateProfileBio,
 *     updateActiveStatus, lockPoll. Tat ca tool goi cac ham nay deu bat
 *     buoc `confirmed=true` (chi true khi user da duyet ro viec nay).
 *   - KHONG dangerous: getPendingGroupMembers, getGroupLinkDetail,
 *     addPollOptions, createNote, sendSticker, sendLink, forwardMessage,
 *     getCloudMessage, getGroupChatHistory, acceptFriendRequest.
 *   - acceptFriendRequest thuoc FRIEND_METHODS: cau noi chi chay khi
 *     .env sidecar bat ZALO_FRIEND_TOOLS=true (giong sendFriendRequest).
 * - Shape zca-js (node_modules/zca-js trong repo sidecar):
 *   - changeGroupName(name, groupId)
 *   - addUserToGroup(memberId|string[], groupId) /
 *     removeUserFromGroup(memberId|string[], groupId)
 *   - addGroupDeputy(memberId|string[], groupId) /
 *     removeGroupDeputy(memberId|string[], groupId)
 *   - getPendingGroupMembers(groupId)
 *   - reviewPendingMemberRequest({members, isApprove}, groupId)
 *   - enableGroupLink(groupId) / disableGroupLink(groupId)
 *   - getGroupLinkDetail(groupId)
 *   - createGroup({name?, members: string[], avatarSource?})
 *   - inviteUserToGroups(userId, groupId|string[])
 *   - joinGroupLink(link)
 *   - lockPoll(pollId:number)
 *   - addPollOptions({pollId, options:[{voted, content}], votedOptionIds})
 *   - createNote({title, pinAct?}, groupId)
 *   - sendSticker({id, cateId, type}, threadId, type?)
 *   - sendLink({msg?, link, ttl?}, threadId, type?)
 *   - forwardMessage({message, ttl?, reference?}, threadIds, type?)
 *     (message la NOI DUNG tin can chuyen tiep, dang chuoi)
 *   - getCloudMessage(groupId, lastMsgId?, options?:{isOld?, localMsgIds?, isOA?})
 *   - updateProfileBio(status) / updateActiveStatus(active:boolean)
 *   - acceptFriendRequest(friendId)
 *   - getGroupChatHistory(groupId, count?)
 *
 * Guard: moi tool co tac dung (khong phai doc) deu goi
 * guard.assertSendAllowed TRUOC moi lenh cau (chi chu nhan, nhom chi
 * nhom trong allowlist — mac dinh chi Tesst, nhom chua duyet se bi
 * `guard: group_not_allowed`). He qua can biet:
 * - 4 tool doc (getPendingGroupMembers, getGroupLinkDetail,
 *   getGroupChatHistory, getCloudMessage) KHONG qua guard — giong cac
 *   tool doc hien co (zalo_get_group_info, zalo_search_stickers...).
 * - 4 tool khong gan thread co san (createGroup, joinGroupLink,
 *   updateProfileBio, updateActiveStatus) KHONG qua guard thread cua
 *   adapter (chua co thread de kiem allowlist); bao ve o day la cau
 *   noi: chi owner + confirmed=true (dangerous) moi chay.
 * - 3 tool gui noi dung (sendSticker, sendLink, forwardMessage) thi
 *   server.mjs ap luat cung P3.2 (assertContextRead) TRUOC khi goi
 *   module nay — giong zalo_send_text / cac tool tuong tac gui.
 * - acceptFriendRequest khong ap P3.2 (nguoi gui loi moi co the chua co
 *   lich su DM nao de doc); chi qua guard voi userId lam DM.
 */

export const GROUP_TOOLS = [
  {
    name: 'zalo_change_group_name',
    description: 'Doi ten mot nhom Zalo (qua invoke changeGroupName). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Qua guard (chi chu nhan, chi nhom trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom can doi ten' },
        name: { type: 'string', description: 'Ten moi cua nhom (khong rong)' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec doi ten nhom nay' },
      },
      required: ['groupId', 'name', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_add_user_to_group',
    description: 'Them mot hoac nhieu thanh vien vao nhom Zalo (qua invoke addUserToGroup). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Qua guard (chi chu nhan, chi nhom trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom' },
        memberIds: { description: 'UID mot nguoi (chuoi) hoac danh sach UID (mang)' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec them nguoi nay vao nhom' },
      },
      required: ['groupId', 'memberIds', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_remove_user_from_group',
    description: 'Xoa mot hoac nhieu thanh vien khoi nhom Zalo (qua invoke removeUserFromGroup). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Qua guard (chi chu nhan, chi nhom trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom' },
        memberIds: { description: 'UID mot nguoi (chuoi) hoac danh sach UID (mang)' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec xoa nguoi nay khoi nhom' },
      },
      required: ['groupId', 'memberIds', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_add_group_deputy',
    description: 'Them mot hoac nhieu pho nhom (qua invoke addGroupDeputy). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Qua guard (chi chu nhan, chi nhom trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom' },
        memberIds: { description: 'UID mot nguoi (chuoi) hoac danh sach UID (mang)' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec them pho nhom' },
      },
      required: ['groupId', 'memberIds', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_remove_group_deputy',
    description: 'Bot mot hoac nhieu pho nhom (qua invoke removeGroupDeputy). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Qua guard (chi chu nhan, chi nhom trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom' },
        memberIds: { description: 'UID mot nguoi (chuoi) hoac danh sach UID (mang)' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec bot pho nhom' },
      },
      required: ['groupId', 'memberIds', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_pending_group_members',
    description: 'Xem danh sach thanh vien dang cho duyet vao nhom Zalo (qua invoke getPendingGroupMembers). Chi doc, khong qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom' },
      },
      required: ['groupId'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_review_pending_member',
    description: 'Duyet hoac tu choi thanh vien dang cho vao nhom Zalo (qua invoke reviewPendingMemberRequest). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Qua guard (chi chu nhan, chi nhom trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom' },
        memberIds: { description: 'UID mot nguoi (chuoi) hoac danh sach UID (mang)' },
        approve: { type: 'boolean', description: 'true = duyet cho vao nhom, false = tu choi' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec duyet/tu choi nguoi nay' },
      },
      required: ['groupId', 'memberIds', 'approve', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_enable_group_link',
    description: 'Bat link moi vao nhom Zalo (qua invoke enableGroupLink). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Qua guard (chi chu nhan, chi nhom trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec bat link moi' },
      },
      required: ['groupId', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_disable_group_link',
    description: 'Tat link moi vao nhom Zalo (qua invoke disableGroupLink). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Qua guard (chi chu nhan, chi nhom trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec tat link moi' },
      },
      required: ['groupId', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_group_link_detail',
    description: 'Xem chi tiet link moi vao nhom Zalo (qua invoke getGroupLinkDetail). Chi doc, khong qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom' },
      },
      required: ['groupId'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_create_group',
    description: 'Tao nhom Zalo moi (qua invoke createGroup). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Nhom moi chua co thread nen KHONG qua guard allowlist cua adapter; bao ve la cau noi (chi owner + confirmed). Moi lan tao nhom can duyet rieng.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Ten nhom moi (tuy chon, bo trong = de Zalo dat ten)' },
        memberIds: { type: 'array', items: { type: 'string' }, description: 'Danh sach UID thanh vien ban dau (it nhat 1 nguoi, tra bang zalo_find_user_by_name, khong doan UID tu ten)' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec tao nhom moi nay' },
      },
      required: ['memberIds', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_invite_user_to_groups',
    description: 'Moi mot nguoi vao mot hoac nhieu nhom Zalo cung luc (qua invoke inviteUserToGroups). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Qua guard tung nhom dich (chi chu nhan, chi nhom trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string', description: 'UID cua nguoi duoc moi (tra bang zalo_find_user_by_name, khong doan UID tu ten)' },
        groupIds: { type: 'array', items: { type: 'string' }, description: 'Danh sach ID nhom moi vao (it nhat 1 nhom)' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec moi nguoi nay vao cac nhom nay' },
      },
      required: ['userId', 'groupIds', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_join_group_link',
    description: 'Vao mot nhom Zalo bang link moi (qua invoke joinGroupLink). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Chua co thread nen KHONG qua guard allowlist cua adapter; bao ve la cau noi (chi owner + confirmed).',
    inputSchema: {
      type: 'object',
      properties: {
        link: { type: 'string', description: 'Link moi vao nhom Zalo (vd. https://zalo.me/g/xxxx)' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec vao nhom bang link nay' },
      },
      required: ['link', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_lock_poll',
    description: 'Khoa mot poll Zalo (qua invoke lockPoll) — khoa roi thi khong vote them duoc. BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Can them threadId/threadType cua nhom CHI DE guard (khong chuyen xuong zca-js). Qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        pollId: { type: 'integer', description: 'ID cua poll (so)' },
        threadId: { type: 'string', description: 'ID nhom chua poll (chi de guard)' },
        threadType: { type: 'integer', description: '1 = nhom (poll chi co trong nhom)', enum: [1] },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec khoa poll nay' },
      },
      required: ['pollId', 'threadId', 'threadType', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_add_poll_options',
    description: 'Them lua chon vao mot poll Zalo (qua invoke addPollOptions). Can them threadId/threadType cua nhom CHI DE guard (khong chuyen xuong zca-js). Qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        pollId: { type: 'integer', description: 'ID cua poll (so)' },
        options: { type: 'array', items: { type: 'string' }, description: 'Danh sach lua chon moi (it nhat 1 muc, moi muc la chuoi khong rong)' },
        votedOptionIds: { type: 'array', items: { type: 'integer' }, description: 'Danh sach id lua chon da vote san (tuy chon, mac dinh rong)' },
        threadId: { type: 'string', description: 'ID nhom chua poll (chi de guard)' },
        threadType: { type: 'integer', description: '1 = nhom (poll chi co trong nhom)', enum: [1] },
      },
      required: ['pollId', 'options', 'threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_create_note',
    description: 'Tao ghi chu trong mot nhom Zalo (qua invoke createNote). Qua guard (chi chu nhan, chi nhom trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom tao ghi chu' },
        title: { type: 'string', description: 'Tieu de / noi dung ghi chu (khong rong)' },
        pinAct: { type: 'boolean', description: 'true = ghim ghi chu len dau nhom' },
      },
      required: ['groupId', 'title'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_send_sticker',
    description: 'Gui sticker vao mot hoi thoai Zalo (qua invoke sendSticker). `stickerId`/`cateId`/`type` lay tu zalo_search_stickers hoac zalo_get_sticker_detail. Qua guard + luat cung P3.2 (phai doc lich su thread truoc khi gui).',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        stickerId: { type: 'integer', description: 'id cua sticker (so)' },
        cateId: { type: 'integer', description: 'cateId cua sticker (so)' },
        type: { type: 'integer', description: 'type cua sticker (so)' },
      },
      required: ['threadId', 'threadType', 'stickerId', 'cateId', 'type'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_send_link',
    description: 'Gui link (kem loi nhan tuy chon) vao mot hoi thoai Zalo (qua invoke sendLink). Qua guard + luat cung P3.2 (phai doc lich su thread truoc khi gui).',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        link: { type: 'string', description: 'Link can gui (http/https)' },
        msg: { type: 'string', description: 'Loi nhan kem theo link (tuy chon)' },
        ttl: { type: 'integer', description: 'Thoi gian song (giay), mac dinh 0', minimum: 0 },
      },
      required: ['threadId', 'threadType', 'link'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_forward_message',
    description: 'Chuyen tiep mot tin nhan (noi dung chu) toi mot hoac nhieu hoi thoai Zalo (qua invoke forwardMessage). Qua guard tung thread dich + luat cung P3.2 (phai doc lich su tung thread dich truoc khi gui).',
    inputSchema: {
      type: 'object',
      properties: {
        message: { type: 'string', description: 'Noi dung tin can chuyen tiep (khong rong)' },
        threadIds: { type: 'array', items: { type: 'string' }, description: 'Danh sach ID hoi thoai dich (it nhat 1)' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom (tat ca thread dich cung mot loai)', enum: [0, 1] },
        ttl: { type: 'integer', description: 'Thoi gian song (giay), mac dinh 0', minimum: 0 },
        reference: { type: 'object', description: 'Thong tin tin goc neu co (tuy chon): {id, ts, logSrcType, fwLvl}' },
      },
      required: ['message', 'threadIds', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_cloud_message',
    description: 'Xem tin nhan cloud (tin cu luu tren may chu Zalo) cua mot nhom (qua invoke getCloudMessage). Chi doc, khong qua guard. `lastMsgId` lam con tro lay trang cu hon; tra ve truong `hasMore`/`isOld` de phan trang tiep.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom can xem tin cloud' },
        lastMsgId: { type: 'string', description: 'Con tro phan trang (lay tu `lastMsgId` cua lan goi truoc; bo trong = trang moi nhat)' },
        isOld: { type: 'boolean', description: 'true = lay tu kho tin cu (lay tu `isOld` cua lan goi truoc)' },
      },
      required: ['threadId'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_update_profile_bio',
    description: 'Doi tieu su (bio) cua chinh tai khoan Zalo dang lam bot (qua invoke updateProfileBio). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Khong gan thread nen KHONG qua guard allowlist cua adapter; bao ve la cau noi (chi owner + confirmed).',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Tieu su moi (khong rong)' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec doi tieu su' },
      },
      required: ['status', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_update_active_status',
    description: 'Doi trang thai hoat dong cua chinh tai khoan Zalo dang lam bot (qua invoke updateActiveStatus). BAT BUOC confirmed=true — cau noi xep ham nay la dangerous. Khong gan thread nen KHONG qua guard allowlist cua adapter; bao ve la cau noi (chi owner + confirmed).',
    inputSchema: {
      type: 'object',
      properties: {
        active: { type: 'boolean', description: 'true = dang hoat dong (online), false = ban/offline' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec doi trang thai hoat dong' },
      },
      required: ['active', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_accept_friend_request',
    description: 'Chap nhan loi moi ket ban Zalo (qua invoke acceptFriendRequest; cau noi chi chay khi ZALO_FRIEND_TOOLS=true trong .env sidecar, giong zalo_send_friend_request). Qua guard voi userId lam DM (chi chu nhan + nhip gui). Khong ap luat cung P3.2 (nguoi gui loi moi co the chua co lich su DM).',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string', description: 'UID cua nguoi gui loi moi ket ban (tra bang zalo_find_user_by_name, khong doan UID tu ten)' },
      },
      required: ['userId'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_group_chat_history',
    description: 'Doc lich su tin nhan LIVE cua mot nhom Zalo truc tiep tu Zalo (qua invoke getGroupChatHistory) — khac zalo_get_history (doc tu kho SQLite cua sidecar). Chi doc, khong qua guard. Luu y: khong ghi vao context_reads, muon gui sau do thi doc them bang zalo_get_history hoac zalo_reply_context.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom can doc lich su live' },
        count: { type: 'integer', description: 'So tin toi da, 1-100, mac dinh 30', minimum: 1, maximum: 100 },
      },
      required: ['threadId'],
      additionalProperties: false,
    },
  },
];

// ---------------------------------------------------------------------------
// Xu ly: guard TRUOC, roi goi dung lenh invoke (giong handleInteraction)
// ---------------------------------------------------------------------------

function requireThread(args) {
  const threadId = String(args?.threadId || '');
  const threadType = Number(args?.threadType);
  if (!threadId) throw new Error('thieu threadId');
  if (threadType !== 0 && threadType !== 1) throw new Error('threadType phai la 0 (rieng) hoac 1 (nhom)');
  return { threadId, threadType };
}

function requireGroupId(args) {
  const groupId = String(args?.groupId || '').trim();
  if (!groupId) throw new Error('thieu groupId (ID nhom)');
  return groupId;
}

function requireConfirmed(args, actionLabel) {
  if (args?.confirmed !== true) {
    throw new Error(`${actionLabel} can xac nhan ro rang (confirmed=true) — chi true khi user da duyet ro viec nay`);
  }
}

function guardThread(guard, ownerUid, threadId, threadType) {
  if (!guard || typeof guard.assertSendAllowed !== 'function') {
    throw new Error('thieu guard (assertSendAllowed) — khong goi cau khi chua qua guard');
  }
  guard.assertSendAllowed({ actorUid: ownerUid, threadId, threadType });
}

// UID mot nguoi (chuoi) hoac danh sach UID (mang) -> mang UID khong rong.
function memberIdList(input) {
  const raw = Array.isArray(input) ? input : (input != null ? [input] : []);
  const ids = raw.map((v) => String(v ?? '').trim()).filter(Boolean);
  if (!ids.length) throw new Error('can it nhat 1 UID thanh vien (memberIds)');
  return ids;
}

function requirePollId(args) {
  const pollId = Number(args?.pollId);
  if (!Number.isFinite(pollId)) throw new Error('pollId phai la so');
  return pollId;
}

/**
 * Xu ly 1 trong 24 tool quan ly nhom / poll / ghi chu / gui / ho so.
 * @param {string} name - ten tool
 * @param {object} args - tham so tool
 * @param {{ bridgeCall: Function, guard: { assertSendAllowed: Function }, ownerUid: string }} ctx
 *   bridgeCall: ham bridgeCall cua server.mjs (type, fields, opts?) => Promise.
 *   bridgeCall truyen opts { confirmed: true } thi auth.confirmed=true —
 *   cau noi (zalo-policy.js) moi cho chay ham dangerous.
 * Guard chay TRUOC moi lenh cau co tac dung. Khong goi Zalo that o day
 * khi test bang mock (xem bin/group-tools.test.mjs).
 */
export async function handleGroupTools(name, args, { bridgeCall, guard, ownerUid } = {}) {
  if (typeof bridgeCall !== 'function') throw new Error('thieu bridgeCall');
  const a = args || {};

  switch (name) {
    case 'zalo_change_group_name': {
      const groupId = requireGroupId(a);
      const newName = String(a.name || '').trim();
      if (!newName) throw new Error('thieu name (ten moi cua nhom)');
      guardThread(guard, ownerUid, groupId, 1);
      requireConfirmed(a, 'doi ten nhom');
      return bridgeCall('invoke', {
        method: 'changeGroupName',
        args: [newName, groupId],
        threadId: groupId,
        threadType: 1,
      }, { confirmed: true });
    }

    case 'zalo_add_user_to_group': {
      const groupId = requireGroupId(a);
      const ids = memberIdList(a.memberIds);
      guardThread(guard, ownerUid, groupId, 1);
      requireConfirmed(a, 'them thanh vien vao nhom');
      return bridgeCall('invoke', {
        method: 'addUserToGroup',
        args: [ids.length === 1 ? ids[0] : ids, groupId],
        threadId: groupId,
        threadType: 1,
      }, { confirmed: true });
    }

    case 'zalo_remove_user_from_group': {
      const groupId = requireGroupId(a);
      const ids = memberIdList(a.memberIds);
      guardThread(guard, ownerUid, groupId, 1);
      requireConfirmed(a, 'xoa thanh vien khoi nhom');
      return bridgeCall('invoke', {
        method: 'removeUserFromGroup',
        args: [ids.length === 1 ? ids[0] : ids, groupId],
        threadId: groupId,
        threadType: 1,
      }, { confirmed: true });
    }

    case 'zalo_add_group_deputy': {
      const groupId = requireGroupId(a);
      const ids = memberIdList(a.memberIds);
      guardThread(guard, ownerUid, groupId, 1);
      requireConfirmed(a, 'them pho nhom');
      return bridgeCall('invoke', {
        method: 'addGroupDeputy',
        args: [ids.length === 1 ? ids[0] : ids, groupId],
        threadId: groupId,
        threadType: 1,
      }, { confirmed: true });
    }

    case 'zalo_remove_group_deputy': {
      const groupId = requireGroupId(a);
      const ids = memberIdList(a.memberIds);
      guardThread(guard, ownerUid, groupId, 1);
      requireConfirmed(a, 'bot pho nhom');
      return bridgeCall('invoke', {
        method: 'removeGroupDeputy',
        args: [ids.length === 1 ? ids[0] : ids, groupId],
        threadId: groupId,
        threadType: 1,
      }, { confirmed: true });
    }

    case 'zalo_get_pending_group_members': {
      const groupId = requireGroupId(a);
      return bridgeCall('invoke', { method: 'getPendingGroupMembers', args: [groupId] });
    }

    case 'zalo_review_pending_member': {
      const groupId = requireGroupId(a);
      const ids = memberIdList(a.memberIds);
      if (typeof a.approve !== 'boolean') throw new Error('approve phai la boolean (true = duyet, false = tu choi)');
      guardThread(guard, ownerUid, groupId, 1);
      requireConfirmed(a, 'duyet/tu choi thanh vien cho vao nhom');
      return bridgeCall('invoke', {
        method: 'reviewPendingMemberRequest',
        args: [{ members: ids.length === 1 ? ids[0] : ids, isApprove: a.approve }, groupId],
        threadId: groupId,
        threadType: 1,
      }, { confirmed: true });
    }

    case 'zalo_enable_group_link': {
      const groupId = requireGroupId(a);
      guardThread(guard, ownerUid, groupId, 1);
      requireConfirmed(a, 'bat link moi vao nhom');
      return bridgeCall('invoke', {
        method: 'enableGroupLink',
        args: [groupId],
        threadId: groupId,
        threadType: 1,
      }, { confirmed: true });
    }

    case 'zalo_disable_group_link': {
      const groupId = requireGroupId(a);
      guardThread(guard, ownerUid, groupId, 1);
      requireConfirmed(a, 'tat link moi vao nhom');
      return bridgeCall('invoke', {
        method: 'disableGroupLink',
        args: [groupId],
        threadId: groupId,
        threadType: 1,
      }, { confirmed: true });
    }

    case 'zalo_get_group_link_detail': {
      const groupId = requireGroupId(a);
      return bridgeCall('invoke', { method: 'getGroupLinkDetail', args: [groupId] });
    }

    case 'zalo_create_group': {
      const ids = memberIdList(a.memberIds);
      requireConfirmed(a, 'tao nhom moi');
      const options = { members: ids };
      const groupName = String(a.name || '').trim();
      if (groupName) options.name = groupName;
      // Nhom moi chua co thread: khong qua guard allowlist; cau noi chi
      // cho owner + confirmed=true chay createGroup (dangerous).
      return bridgeCall('invoke', {
        method: 'createGroup',
        args: [options],
        threadId: ownerUid,
        threadType: 0,
      }, { confirmed: true });
    }

    case 'zalo_invite_user_to_groups': {
      const userId = String(a.userId || '').trim();
      if (!userId) throw new Error('thieu userId (UID cua nguoi duoc moi — tra bang zalo_find_user_by_name, khong doan UID tu ten)');
      const groupIds = Array.isArray(a.groupIds) ? a.groupIds.map((v) => String(v ?? '').trim()).filter(Boolean) : [];
      if (!groupIds.length) throw new Error('can it nhat 1 nhom (groupIds)');
      for (const gid of groupIds) guardThread(guard, ownerUid, gid, 1);
      requireConfirmed(a, 'moi nguoi vao nhieu nhom');
      return bridgeCall('invoke', {
        method: 'inviteUserToGroups',
        args: [userId, groupIds.length === 1 ? groupIds[0] : groupIds],
        threadId: groupIds[0],
        threadType: 1,
      }, { confirmed: true });
    }

    case 'zalo_join_group_link': {
      const link = String(a.link || '').trim();
      if (!link) throw new Error('thieu link (link moi vao nhom)');
      requireConfirmed(a, 'vao nhom bang link');
      // Chua co thread: khong qua guard allowlist; cau noi chi cho owner
      // + confirmed=true chay joinGroupLink (dangerous).
      return bridgeCall('invoke', {
        method: 'joinGroupLink',
        args: [link],
        threadId: ownerUid,
        threadType: 0,
      }, { confirmed: true });
    }

    case 'zalo_lock_poll': {
      const { threadId, threadType } = requireThread(a);
      if (threadType !== 1) throw new Error('khoa poll chi co trong nhom (threadType phai la 1)');
      guardThread(guard, ownerUid, threadId, threadType);
      const pollId = requirePollId(a);
      requireConfirmed(a, 'khoa poll');
      return bridgeCall('invoke', {
        method: 'lockPoll',
        args: [pollId],
        threadId,
        threadType,
      }, { confirmed: true });
    }

    case 'zalo_add_poll_options': {
      const { threadId, threadType } = requireThread(a);
      if (threadType !== 1) throw new Error('them lua chon poll chi co trong nhom (threadType phai la 1)');
      guardThread(guard, ownerUid, threadId, threadType);
      const pollId = requirePollId(a);
      const options = Array.isArray(a.options) ? a.options.map((o) => String(o ?? '').trim()) : [];
      if (!options.length) throw new Error('can it nhat 1 lua chon moi (options)');
      if (options.some((o) => !o)) throw new Error('moi lua chon trong options phai la chuoi khong rong');
      let votedOptionIds = [];
      if (a.votedOptionIds != null) {
        if (!Array.isArray(a.votedOptionIds) || a.votedOptionIds.some((v) => !Number.isFinite(Number(v)))) {
          throw new Error('votedOptionIds phai la mang cac id (so)');
        }
        votedOptionIds = a.votedOptionIds.map((v) => Number(v));
      }
      return bridgeCall('invoke', {
        method: 'addPollOptions',
        args: [{ pollId, options: options.map((content) => ({ voted: false, content })), votedOptionIds }],
        threadId,
        threadType,
      });
    }

    case 'zalo_create_note': {
      const groupId = requireGroupId(a);
      const title = String(a.title || '').trim();
      if (!title) throw new Error('thieu title (tieu de / noi dung ghi chu)');
      guardThread(guard, ownerUid, groupId, 1);
      const options = { title };
      if (a.pinAct !== undefined) options.pinAct = Boolean(a.pinAct);
      return bridgeCall('invoke', {
        method: 'createNote',
        args: [options, groupId],
        threadId: groupId,
        threadType: 1,
      });
    }

    case 'zalo_send_sticker': {
      const { threadId, threadType } = requireThread(a);
      guardThread(guard, ownerUid, threadId, threadType);
      const stickerId = Number(a.stickerId);
      const cateId = Number(a.cateId);
      const type = Number(a.type);
      if (!Number.isFinite(stickerId) || !Number.isFinite(cateId) || !Number.isFinite(type)) {
        throw new Error('stickerId, cateId va type phai la so (lay tu zalo_search_stickers hoac zalo_get_sticker_detail)');
      }
      return bridgeCall('invoke', {
        method: 'sendSticker',
        args: [{ id: stickerId, cateId, type }, threadId, threadType],
        threadId,
        threadType,
      });
    }

    case 'zalo_send_link': {
      const { threadId, threadType } = requireThread(a);
      guardThread(guard, ownerUid, threadId, threadType);
      const link = String(a.link || '').trim();
      if (!/^https?:\/\//.test(link)) throw new Error('link phai la URL http/https');
      const options = { link };
      if (a.msg != null) options.msg = String(a.msg);
      if (a.ttl != null) {
        const ttl = Number(a.ttl);
        if (!Number.isFinite(ttl) || ttl < 0) throw new Error('ttl phai la so giay (>= 0)');
        options.ttl = ttl;
      }
      return bridgeCall('invoke', {
        method: 'sendLink',
        args: [options, threadId, threadType],
        threadId,
        threadType,
      });
    }

    case 'zalo_forward_message': {
      const { threadType } = requireThread({ threadId: 'x', threadType: a.threadType });
      const message = String(a.message || '').trim();
      if (!message) throw new Error('thieu message (noi dung tin can chuyen tiep)');
      const threadIds = Array.isArray(a.threadIds) ? a.threadIds.map((v) => String(v ?? '').trim()).filter(Boolean) : [];
      if (!threadIds.length) throw new Error('can it nhat 1 hoi thoai dich (threadIds)');
      for (const tid of threadIds) guardThread(guard, ownerUid, tid, threadType);
      const payload = { message };
      if (a.ttl != null) {
        const ttl = Number(a.ttl);
        if (!Number.isFinite(ttl) || ttl < 0) throw new Error('ttl phai la so giay (>= 0)');
        payload.ttl = ttl;
      }
      if (a.reference != null) {
        if (typeof a.reference !== 'object' || Array.isArray(a.reference)) throw new Error('reference phai la object {id, ts, logSrcType, fwLvl}');
        payload.reference = a.reference;
      }
      return bridgeCall('invoke', {
        method: 'forwardMessage',
        args: [payload, threadIds, threadType],
        threadId: threadIds[0],
        threadType,
      });
    }

    case 'zalo_get_cloud_message': {
      const { threadId } = requireThread({ threadId: a.threadId, threadType: 0 });
      const invokeArgs = [threadId];
      if (a.lastMsgId != null) invokeArgs.push(String(a.lastMsgId));
      if (a.isOld !== undefined) {
        if (invokeArgs.length < 2) invokeArgs.push(undefined);
        invokeArgs.push({ isOld: Boolean(a.isOld) });
      }
      return bridgeCall('invoke', { method: 'getCloudMessage', args: invokeArgs });
    }

    case 'zalo_update_profile_bio': {
      const status = String(a.status || '').trim();
      if (!status) throw new Error('thieu status (tieu su moi)');
      requireConfirmed(a, 'doi tieu su tai khoan');
      // Khong gan thread: khong qua guard allowlist; cau noi chi cho
      // owner + confirmed=true chay updateProfileBio (dangerous).
      return bridgeCall('invoke', {
        method: 'updateProfileBio',
        args: [status],
        threadId: ownerUid,
        threadType: 0,
      }, { confirmed: true });
    }

    case 'zalo_update_active_status': {
      if (typeof a.active !== 'boolean') throw new Error('active phai la boolean (true = online, false = ban/offline)');
      requireConfirmed(a, 'doi trang thai hoat dong');
      return bridgeCall('invoke', {
        method: 'updateActiveStatus',
        args: [a.active],
        threadId: ownerUid,
        threadType: 0,
      }, { confirmed: true });
    }

    case 'zalo_accept_friend_request': {
      const userId = String(a.userId || '').trim();
      if (!userId) throw new Error('thieu userId (UID cua nguoi gui loi moi ket ban — tra bang zalo_find_user_by_name, khong doan UID tu ten)');
      // Dung DM voi chinh nguoi do (threadType 0) CHI DE guard (owner-only
      // + nhip gui); cau noi khong dung thread nay cho acceptFriendRequest.
      guardThread(guard, ownerUid, userId, 0);
      return bridgeCall('invoke', {
        method: 'acceptFriendRequest',
        args: [userId],
        threadId: userId,
        threadType: 0,
      });
    }

    case 'zalo_get_group_chat_history': {
      const { threadId } = requireThread({ threadId: a.threadId, threadType: 1 });
      const count = Math.min(Math.max(Number(a.count) || 30, 1), 100);
      return bridgeCall('invoke', { method: 'getGroupChatHistory', args: [threadId, count] });
    }

    default:
      throw new Error(`tool quan ly nhom khong ton tai: ${name}`);
  }
}
