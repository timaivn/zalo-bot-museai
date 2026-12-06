/**
 * interactions.mjs — P2.1 / P2.2 / P2.3 (dot 1+2 nang cap Zalo tools).
 *
 * Module moi, khong sua server.mjs / client.py / guard.mjs. Coordinator
 * wiring theo patch snippet o bao cao build (import + spread
 * INTERACTION_TOOLS + case runTool + mo rong runSendTool + ALLOWED_TOOLS).
 *
 * Xac minh method truoc khi viet (2026-11-10, doc code that, khong doan):
 * - hermes-bridge.js ALLOWED_METHODS (:129-153) co du: sendSeenEvent,
 *   sendTypingEvent, addReaction, setPinnedConversations, setMute,
 *   createReminder, getListReminder, removeReminder, createPoll,
 *   getPollDetail, votePoll. Khong tool nao BLOCKED.
 * - Lenh rieng cua cau: 'typing' (:1094) -> sendTypingEvent(threadId, type);
 *   'reaction' (:1100) -> addReaction(icon, {data:{msgId, cliMsgId},
 *   threadId, type}); 'seen' (:1110) -> sendSeenEvent(cmd.message, type).
 * - 'invoke' (:1296-1319): kiem tra ALLOWED_METHODS roi goi
 *   zaloApi[method](...cmd.args). Khong co method moi nao can mo.
 * - Shape zca-js (node_modules/zca-js trong repo sidecar):
 *   - sendSeenEvent(messages, type): messages la 1 object hoac mang
 *     1-50 object {msgId, cliMsgId, uidFrom, idTo, msgType, st, at, cmd,
 *     ts} — tuc la doi tuong tin THO (raw message), cung thread. Chi co
 *     msgId/cliMsgId thi KHONG du (thieu uidFrom/idTo/msgType) -> tool
 *     zalo_send_seen bat buoc nhan `message` dang raw object/mang.
 *   - addReaction(icon, {data:{msgId, cliMsgId}, threadId, type}):
 *     icon la GIA TRI Reactions (vd. "/-heart"), khong phai ten enum.
 *     Case 'reaction' cua cau KHONG map ten -> gia tri (chi case
 *     'ack_message' moi map), nen adapter tu map ten (HEART) -> gia tri.
 *   - setPinnedConversations(pinned:boolean, threadId:string|string[],
 *     type?): tra "".
 *   - setMute(params:{duration?, action?}, threadId, type?): duration
 *     mac dinh FOREVER (-1) neu khong truyen; action MUTE=1 / UNMUTE=3;
 *     duration co the la so giay hoac "until8AM".
 *   - createReminder(options:{title, emoji?, startTime?, repeat?},
 *     threadId, type?): startTime la epoch MS (mac dinh Date.now());
 *     repeat: 0=None, 1=Daily, 2=Weekly, 3=Monthly.
 *   - getListReminder(options:{page?, count?}, threadId, type?):
 *     mac dinh page=1, count=20.
 *   - removeReminder(reminderId:string, threadId, type?).
 *   - createPoll(options:{question, options[], expiredTime?,
 *     allowMultiChoices?, allowAddNewOption?, hideVotePreview?,
 *     isAnonymous?}, groupId:string): expiredTime la MS, 0 = khong het
 *     han; CHI nhom (khong co threadType).
 *   - getPollDetail(pollId:number): 1 tham so so.
 *   - votePoll(pollId:number, optionId:number|number[]): mang rong =
 *     bo vote.
 * - Cau 'send' (hermes-bridge.js:1029-1087): chi chuyen cmd.quote o
 *   chunk dau tien; mentions thi cau TU dao @Ten trong text qua danh ba
 *   thanh vien nhom (:1042-1057) — khong co duong chuyen `mentions` tu
 *   adapter sang cau. Nen P2.1: applyMention chi can them tien to
 *   "@Ten " vao text de cau dao ra; mang mentions tra ve KHONG gui di.
 *
 * Guard: moi tool trong module nay deu goi guard.assertSendAllowed
 * TRUOC moi lenh cau (chi chu nhan, nhom chi Tesst, nhip nhu gui).
 * He qua can biet: zalo_list_reminders / zalo_get_poll la doc nhung van
 * qua guard nen van tieu 1 token nhip gui; zalo_vote_poll /
 * zalo_get_poll khong co thread trong loi goi zca-js nen can them
 * threadId/threadType CHI DE guard (khong chuyen xuong zca-js).
 */

// ---------------------------------------------------------------------------
// P2.1 — ham thuan port tu messageDecoration.ts (source review)
// ---------------------------------------------------------------------------

/**
 * Build a quote payload from a trigger context (or a DB row). Returns
 * undefined when the source lacks the ids needed to quote — caller then
 * sends without a quote rather than dropping the reply.
 * Shape zca-js: { content, msgType, propertyExt, uidFrom, msgId,
 * cliMsgId, ts, ttl }. Chap nhan ca quote da chuan hoa san (cung ten
 * truong) va QuoteSource tho (fromId/rawContent/rawMsgType/timestamp).
 */
export function buildQuote(src) {
  if (!src || typeof src !== 'object') return undefined;
  const msgId = String(src.msgId || '').trim();
  const cliMsgId = src.cliMsgId ?? src.msgId ?? '';
  if (!msgId && !String(cliMsgId).trim()) return undefined;

  return {
    content: src.content ?? src.rawContent ?? '',
    msgType: src.rawMsgType ?? src.msgType ?? 1,
    propertyExt: src.propertyExt ?? null,
    uidFrom: String(src.uidFrom || src.fromId || ''),
    msgId: msgId || String(cliMsgId),
    cliMsgId,
    ts: Number(src.ts || src.timestamp || Date.now()),
    ttl: Number(src.ttl || 0),
  };
}

/**
 * Prefix "@Name " to `text` and return the matching mention span.
 * Strips a leading literal "@Name" the model already wrote (avoids double @).
 * `len` counts code points (`[...tag].length`) — matches how zca-js emits
 * TMention for Vietnamese names.
 * NOTE: an astral char (emoji) in a display name would be off by one —
 * upgrade to a UTF-16-unit count if that ever shows up.
 */
export function applyMention(text, who) {
  let body = String(text || '');
  const name = String(who?.senderName || '').trim();
  const uid = String(who?.senderId || '').trim();
  if (!name || !uid) return { msg: body };

  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const stripSpaceOrAt = new RegExp(`^\\s*@${esc}(?:[,:]?\\s+|(?=\\s*@))`, 'i');
  const stripUpper = new RegExp(`^\\s*@${esc}[,:]?(?=[A-ZĐÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸ])`);
  while (stripSpaceOrAt.test(body) || stripUpper.test(body)) {
    body = body.replace(stripSpaceOrAt, '').replace(stripUpper, '');
  }

  const tag = `@${name} `;
  return {
    msg: tag + body,
    mentions: [{ pos: 0, uid, len: [...tag].length }],
  };
}

/**
 * Giai quyet tham so `mention` cua zalo_send_text.
 * Quy tac (plan P2.1): tag theo UID DA TRA tu zalo_find_user_by_name,
 * khong doan UID tu ten; ten trung nhau -> khong tag, ghi canh bao.
 *
 * Chap nhan:
 * - { uid, name } -> tag dung nguoi do.
 * - { name, matches: [{uid, name}, ...] } (ket qua tra ten):
 *   1 ket qua -> tag; 0 hoac >=2 ket qua -> khong tag + warning.
 * - { name } khong uid, khong matches -> THROW (goi sai: phai tra UID
 *   truoc; khong doan UID tu ten).
 * - { uid } khong name -> THROW (can ten de viet "@Ten ").
 * Tra ve { text, mentions, warning } — text chua tag neu tag duoc,
 * giu nguyen neu khong tag; warning la string hoac null.
 */
export function resolveMention(text, mention) {
  const body = String(text || '');
  if (mention == null) return { text: body, mentions: undefined, warning: null };
  if (typeof mention !== 'object' || Array.isArray(mention)) {
    throw new Error('mention phai la object {uid, name} hoac {name, matches}');
  }
  const name = String(mention.name || '').trim();
  const uid = String(mention.uid || '').trim();
  if (Array.isArray(mention.matches)) {
    const matches = mention.matches.filter((m) => m && String(m.uid || '').trim());
    if (matches.length === 1) {
      const only = matches[0];
      const applied = applyMention(body, { senderId: String(only.uid), senderName: String(only.name || name) });
      return { ...applied, text: applied.msg, warning: null };
    }
    const label = name || 'ten nay';
    return {
      text: body,
      mentions: undefined,
      warning: matches.length === 0
        ? `mention: khong tim thay ai ten "${label}" — gui khong tag`
        : `mention: trung ten "${label}" (${matches.length} nguoi) — khong tag, tra lai UID bang zalo_find_user_by_name roi chon dung nguoi`,
    };
  }
  if (!uid) {
    throw new Error('mention thieu UID — tra UID truoc bang zalo_find_user_by_name, khong doan UID tu ten');
  }
  if (!name) {
    throw new Error('mention thieu name — can ten de viet "@Ten "');
  }
  const applied = applyMention(body, { senderId: uid, senderName: name });
  return { ...applied, text: applied.msg, warning: null };
}

// ---------------------------------------------------------------------------
// P2.2 — bang reaction: ten enum Reactions (zca-js) -> gia tri icon.
// Case 'reaction' cua cau truyen thang cmd.icon vao addReaction nen
// adapter phai map truoc. Chap nhan ca ten (HEART, khong phan biet hoa
// thuong) va gia tri tho ("/-heart").
// ---------------------------------------------------------------------------

export const REACTION_ICONS = {
  HEART: '/-heart',
  LIKE: '/-strong',
  HAHA: ':>',
  WOW: ':o',
  CRY: ':-((',
  ANGRY: ':-h',
  KISS: ':-*',
  TEARS_OF_JOY: ":')",
  SHIT: '/-shit',
  ROSE: '/-rose',
  BROKEN_HEART: '/-break',
  DISLIKE: '/-weak',
  LOVE: ';xx',
  CONFUSED: ';-/',
  WINK: ';-)',
  FADE: '/-fade',
  SUN: '/-li',
  BIRTHDAY: '/-bd',
  BOMB: '/-bome',
  OK: '/-ok',
  PEACE: '/-v',
  THANKS: '/-thanks',
  PUNCH: '/-punch',
  SHARE: '/-share',
  PRAY: '_()_',
  NO: '/-no',
  BAD: '/-bad',
  LOVE_YOU: '/-loveu',
  SAD: '--b',
  VERY_SAD: ':((',
  COOL: 'x-)',
  NERD: '8-)',
  BIG_SMILE: ';-d',
  SUNGLASSES: 'b-)',
  NEUTRAL: ':--|',
  SAD_FACE: 'p-(',
  BYE: ':-bye',
  SLEEPY: '|-)',
  WIPE: ':wipe',
  DIG: ':-dig',
  ANGUISH: '&-(',
  HANDCLAP: ':handclap',
  ANGRY_FACE: '>-|',
  F_CHAIR: ':-f',
  L_CHAIR: ':-l',
  R_CHAIR: ':-r',
  SILENT: ';-x',
  SURPRISE: ':-o',
  EMBARRASSED: ';-s',
  AFRAID: ';-a',
  SAD2: ':-<',
  BIG_LAUGH: ':))',
  RICH: '$-)',
  BEER: '/-beer',
  NONE: '',
};

export function resolveReactionIcon(input) {
  const raw = String(input || '').trim();
  if (!raw) throw new Error('thieu icon reaction');
  const byName = REACTION_ICONS[raw.toUpperCase()];
  if (byName !== undefined) return byName;
  const knownValues = new Set(Object.values(REACTION_ICONS));
  if (knownValues.has(raw)) return raw;
  throw new Error(`icon reaction khong biet: "${raw}" — dung ten enum, vd. HEART, LIKE, HAHA, WOW, CRY, OK, THANKS`);
}

// ---------------------------------------------------------------------------
// Dinh nghia 11 tool (dung format TOOLS trong server.mjs)
// ---------------------------------------------------------------------------

export const INTERACTION_TOOLS = [
  {
    name: 'zalo_send_typing',
    description: 'Bao "dang nhap" (typing) vao mot hoi thoai Zalo (qua lenh typing cua cau noi). Qua guard (chi chu nhan, nhom chi Tesst).',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
      },
      required: ['threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_send_seen',
    description: 'Danh dau da doc tin Zalo (qua lenh seen cua cau noi -> sendSeenEvent). `message` BAT BUOC la doi tuong tin tho (raw message) hoac mang cac tin tho, moi tin co du msgId, cliMsgId, uidFrom, idTo, msgType (lay tu su kien tin den / lich su); chi co msgId thi khong du de gui seen. Toi da 50 tin, cung 1 thread. Qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        message: { type: 'object', description: 'Doi tuong tin tho (raw message) hoac mang cac tin tho, moi tin co msgId, cliMsgId, uidFrom, idTo, msgType; co the dung `messages` thay the' },
        messages: { type: 'array', description: 'Mang cac doi tuong tin tho (thay cho `message` khi danh dau nhieu tin)' },
      },
      required: ['threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_add_reaction',
    description: 'Tha cam xuc (reaction) vao mot tin Zalo (qua lenh reaction cua cau noi). `icon` la ten enum (HEART, LIKE, HAHA, WOW, CRY, OK, THANKS, ...) hoac gia tri icon tho ("/-heart"). `cliMsgId` bo trong thi lay theo msgId. Qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        msgId: { type: 'string', description: 'msgId cua tin can reaction' },
        cliMsgId: { type: 'string', description: 'cliMsgId cua tin (tuy chon, mac dinh = msgId)' },
        icon: { type: 'string', description: 'Ten enum reaction (HEART, LIKE, HAHA, WOW, ...) hoac gia tri icon ("/-heart")' },
      },
      required: ['threadId', 'threadType', 'msgId', 'icon'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_pin_conversation',
    description: 'Ghim / bo ghim mot hoi thoai Zalo (qua invoke setPinnedConversations). Qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        pinned: { type: 'boolean', description: 'true = ghim, false = bo ghim' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — cau noi yeu cau xac nhan ro rang cho thao tac ghim (dangerous); chi true khi user da duyet ro viec nay' },
      },
      required: ['threadId', 'threadType', 'pinned', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_set_mute',
    description: 'Tat / bat tieng mot hoi thoai Zalo (qua invoke setMute). `muted=true` (mac dinh) tat tieng, `muted=false` bat lai. `duration` la so giay, hoac "1h" / "4h" / "forever" / "until8AM"; bo trong thi tat vinh vien (mac dinh cua zca-js). Qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        muted: { type: 'boolean', description: 'true = tat tieng (mac dinh), false = bat tieng lai' },
        duration: { description: 'Thoi gian tat tieng: so giay (so nguyen, -1 = vinh vien) hoac chuoi "1h" / "4h" / "forever" / "until8AM"' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — cau noi yeu cau xac nhan ro rang cho thao tac tat tieng (dangerous); chi true khi user da duyet ro viec nay' },
      },
      required: ['threadId', 'threadType', 'confirmed'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_create_reminder',
    description: 'Tao nhac viec Zalo trong mot hoi thoai (qua invoke createReminder). Tao that hien voi nguoi khac (nhom thay duoc) nen moi lan tao can duyet rieng. `startTime` la epoch mili-giay (bo trong = ngay bay gio); `repeat` la 0=khong lap, 1=hang ngay, 2=hang tuan, 3=hang thang (hoac chuoi none/daily/weekly/monthly). Qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        title: { type: 'string', description: 'Tieu de nhac viec' },
        emoji: { type: 'string', description: 'Emoji hien kem (mac dinh ⏰ neu bo trong)' },
        startTime: { type: 'integer', description: 'Thoi diem nhac (epoch mili-giay); bo trong = ngay bay gio' },
        repeat: { description: 'Lap lai: 0=khong lap, 1=hang ngay, 2=hang tuan, 3=hang thang; hoac chuoi none/daily/weekly/monthly' },
      },
      required: ['threadId', 'threadType', 'title'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_list_reminders',
    description: 'Liet ke nhac viec Zalo cua mot hoi thoai (qua invoke getListReminder). Chi doc, nhung van qua guard (tieu 1 token nhip gui).',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        page: { type: 'integer', description: 'Trang, bat dau tu 1, mac dinh 1', minimum: 1 },
        count: { type: 'integer', description: 'So muc moi trang, mac dinh 20, toi da 100', minimum: 1, maximum: 100 },
      },
      required: ['threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_remove_reminder',
    description: 'Xoa mot nhac viec Zalo (qua invoke removeReminder). Qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        reminderId: { type: 'string', description: 'ID cua nhac viec can xoa (lay tu zalo_list_reminders)' },
      },
      required: ['threadId', 'threadType', 'reminderId'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_create_poll',
    description: 'Tao tham do y kien (poll) trong mot NHOM Zalo (qua invoke createPoll). Poll hien voi ca nhom nen moi lan tao can duyet rieng. `expiredTime` la epoch mili-giay, 0 = khong het han. Qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: 'ID nhom tao poll' },
        question: { type: 'string', description: 'Cau hoi tham do' },
        options: { type: 'array', items: { type: 'string' }, description: 'Danh sach lua chon (it nhat 2 muc, moi muc la chuoi khong rong)' },
        expiredTime: { type: 'integer', description: 'Thoi diem het han (epoch mili-giay); 0 = khong het han' },
        allowMultiChoices: { type: 'boolean', description: 'Cho chon nhieu lua chon' },
        allowAddNewOption: { type: 'boolean', description: 'Cho thanh vien them lua chon moi' },
        hideVotePreview: { type: 'boolean', description: 'An ket qua truoc khi vote' },
        isAnonymous: { type: 'boolean', description: 'An danh nguoi vote' },
      },
      required: ['groupId', 'question', 'options'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_vote_poll',
    description: 'Bau chon trong mot poll Zalo (qua invoke votePoll). `optionIds` la 1 id hoac mang id lua chon (mang rong = bo vote). Can them threadId/threadType cua nhom CHI DE guard (khong chuyen xuong zca-js). Qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        pollId: { type: 'integer', description: 'ID cua poll (so)' },
        optionIds: { description: 'ID lua chon (so) hoac mang cac id; mang rong = bo vote' },
        threadId: { type: 'string', description: 'ID nhom chua poll (chi de guard)' },
        threadType: { type: 'integer', description: '1 = nhom (poll chi co trong nhom)', enum: [1] },
      },
      required: ['pollId', 'optionIds', 'threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_poll',
    description: 'Xem chi tiet mot poll Zalo (qua invoke getPollDetail). Chi doc, nhung van qua guard (tieu 1 token nhip gui). Can them threadId/threadType cua nhom CHI DE guard (khong chuyen xuong zca-js).',
    inputSchema: {
      type: 'object',
      properties: {
        pollId: { type: 'integer', description: 'ID cua poll (so)' },
        threadId: { type: 'string', description: 'ID nhom chua poll (chi de guard)' },
        threadType: { type: 'integer', description: '1 = nhom (poll chi co trong nhom)', enum: [1] },
      },
      required: ['pollId', 'threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_send_friend_request',
    description: 'Gui loi moi ket ban Zalo cho mot nguoi (qua invoke sendFriendRequest; cau noi chi chay khi ZALO_FRIEND_TOOLS=true trong .env sidecar). DA MO 11/11/2026 theo duyet rieng cua user (gui cho Chuc Nguyen); moi loi moi that van can duyet dung noi dung truoc; qua guard (chi chu nhan + nhip gui).',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string', description: 'UID cua nguoi can ket ban (tra bang zalo_find_user_by_name, khong doan UID tu ten)' },
        message: { type: 'string', description: 'Loi nhan kem theo loi moi (tuy chon, mac dinh "Xin chào, mình kết bạn nhé!", toi da 200 ky tu)' },
      },
      required: ['userId'],
      additionalProperties: false,
    },
  },
];

// ---------------------------------------------------------------------------
// Xu ly: guard TRUOC, roi goi dung lenh cau / invoke
// ---------------------------------------------------------------------------

const REPEAT_MAP = { none: 0, daily: 1, weekly: 2, monthly: 3 };
const MUTE_DURATION_MAP = { '1h': 3600, '4h': 14400, forever: -1, until8AM: 'until8AM' };

function requireThread(args) {
  const threadId = String(args?.threadId || '');
  const threadType = Number(args?.threadType);
  if (!threadId) throw new Error('thieu threadId');
  if (threadType !== 0 && threadType !== 1) throw new Error('threadType phai la 0 (rieng) hoac 1 (nhom)');
  return { threadId, threadType };
}

function guardThread(guard, ownerUid, threadId, threadType) {
  if (!guard || typeof guard.assertSendAllowed !== 'function') {
    throw new Error('thieu guard (assertSendAllowed) — khong goi cau khi chua qua guard');
  }
  guard.assertSendAllowed({ actorUid: ownerUid, threadId, threadType });
}

function mapRepeat(input) {
  if (input == null) return undefined;
  if (typeof input === 'number') {
    if (![0, 1, 2, 3].includes(input)) throw new Error('repeat phai la 0 (khong lap), 1 (hang ngay), 2 (hang tuan) hoac 3 (hang thang)');
    return input;
  }
  const mapped = REPEAT_MAP[String(input).toLowerCase()];
  if (mapped === undefined) throw new Error('repeat phai la 0/1/2/3 hoac none/daily/weekly/monthly');
  return mapped;
}

function mapMuteDuration(input) {
  if (input == null) return undefined;
  if (typeof input === 'number') {
    if (!Number.isInteger(input) || (input !== -1 && input <= 0)) {
      throw new Error('duration phai la so giay nguyen duong, hoac -1 (vinh vien)');
    }
    return input;
  }
  const mapped = MUTE_DURATION_MAP[String(input).trim()];
  if (mapped === undefined) throw new Error('duration phai la so giay hoac "1h" / "4h" / "forever" / "until8AM"');
  return mapped;
}

function validateSeenMessages(input) {
  const raw = input ?? null;
  if (raw == null) throw new Error('zalo_send_seen can `message` (doi tuong tin tho) hoac `messages` (mang tin tho) — chi co msgId thi khong du');
  const list = Array.isArray(raw) ? raw : [raw];
  if (!list.length) throw new Error('message/messages rong — can it nhat 1 tin tho');
  if (list.length > 50) throw new Error('toi da 50 tin moi lan danh dau da doc');
  for (const m of list) {
    if (!m || typeof m !== 'object') throw new Error('moi tin trong message/messages phai la object tin tho');
    for (const f of ['msgId', 'cliMsgId', 'uidFrom', 'idTo', 'msgType']) {
      if (m[f] == null || String(m[f]) === '') {
        throw new Error(`tin tho thieu truong "${f}" — can doi tuong tin tho day du (msgId, cliMsgId, uidFrom, idTo, msgType); chi co msgId thi khong du de gui seen`);
      }
    }
  }
  return raw;
}

/**
 * Xu ly 1 trong 11 tool tuong tac / nhac viec / poll.
 * @param {string} name - ten tool
 * @param {object} args - tham so tool
 * @param {{ bridgeCall: Function, guard: { assertSendAllowed: Function }, ownerUid: string }} ctx
 *   bridgeCall: ham bridgeCall cua server.mjs (type, fields) => Promise.
 *   guard: sendGuard tu guard.mjs. ownerUid: UID chu nhan.
 * Guard chay TRUOC moi lenh cau. Khong goi Zalo that o day khi test
 * bang mock (xem bin/interactions.test.mjs).
 */
export async function handleInteraction(name, args, { bridgeCall, guard, ownerUid } = {}) {
  if (typeof bridgeCall !== 'function') throw new Error('thieu bridgeCall');
  const a = args || {};

  switch (name) {
    case 'zalo_send_typing': {
      const { threadId, threadType } = requireThread(a);
      guardThread(guard, ownerUid, threadId, threadType);
      return bridgeCall('typing', { threadId, threadType });
    }

    case 'zalo_send_seen': {
      const { threadId, threadType } = requireThread(a);
      guardThread(guard, ownerUid, threadId, threadType);
      const message = validateSeenMessages(a.message ?? a.messages);
      return bridgeCall('seen', { threadId, threadType, message });
    }

    case 'zalo_add_reaction': {
      const { threadId, threadType } = requireThread(a);
      guardThread(guard, ownerUid, threadId, threadType);
      const msgId = String(a.msgId || '').trim();
      if (!msgId) throw new Error('thieu msgId');
      const cliMsgId = String(a.cliMsgId || msgId);
      const icon = resolveReactionIcon(a.icon);
      return bridgeCall('reaction', { icon, msgId, cliMsgId, threadId, threadType });
    }

    case 'zalo_pin_conversation': {
      const { threadId, threadType } = requireThread(a);
      guardThread(guard, ownerUid, threadId, threadType);
      if (typeof a.pinned !== 'boolean') throw new Error('pinned phai la boolean (true = ghim, false = bo ghim)');
      // Cau noi (zalo-policy.js) xep setPinnedConversations la dangerous:
      // bat buoc auth.confirmed === true, khong thi tra confirmation_required.
      if (a.confirmed !== true) throw new Error('ghim/bo ghim can xac nhan ro rang (confirmed=true) — chi true khi user da duyet ro viec nay');
      return bridgeCall('invoke', {
        method: 'setPinnedConversations',
        args: [a.pinned, threadId, threadType],
        threadId,
        threadType,
      }, { confirmed: true });
    }

    case 'zalo_set_mute': {
      const { threadId, threadType } = requireThread(a);
      guardThread(guard, ownerUid, threadId, threadType);
      const muted = a.muted !== undefined ? a.muted : true;
      if (typeof muted !== 'boolean') throw new Error('muted phai la boolean');
      // setMute cung la dangerous o cau noi — can confirmed=true nhu pin.
      if (a.confirmed !== true) throw new Error('tat/bat tieng can xac nhan ro rang (confirmed=true) — chi true khi user da duyet ro viec nay');
      const params = { action: muted ? 1 : 3 };
      if (muted) {
        const duration = mapMuteDuration(a.duration);
        if (duration !== undefined) params.duration = duration;
      }
      return bridgeCall('invoke', {
        method: 'setMute',
        args: [params, threadId, threadType],
        threadId,
        threadType,
      }, { confirmed: true });
    }

    case 'zalo_create_reminder': {
      const { threadId, threadType } = requireThread(a);
      guardThread(guard, ownerUid, threadId, threadType);
      const title = String(a.title || '').trim();
      if (!title) throw new Error('thieu title (tieu de nhac viec)');
      const options = { title };
      if (a.emoji != null) options.emoji = String(a.emoji);
      if (a.startTime != null) {
        const st = Number(a.startTime);
        if (!Number.isFinite(st) || st <= 0) throw new Error('startTime phai la epoch mili-giay (> 0)');
        options.startTime = st;
      }
      const repeat = mapRepeat(a.repeat);
      if (repeat !== undefined) options.repeat = repeat;
      return bridgeCall('invoke', {
        method: 'createReminder',
        args: [options, threadId, threadType],
        threadId,
        threadType,
      });
    }

    case 'zalo_list_reminders': {
      const { threadId, threadType } = requireThread(a);
      guardThread(guard, ownerUid, threadId, threadType);
      const page = Math.max(Number(a.page) || 1, 1);
      const count = Math.min(Math.max(Number(a.count) || 20, 1), 100);
      return bridgeCall('invoke', {
        method: 'getListReminder',
        args: [{ page, count }, threadId, threadType],
        threadId,
        threadType,
      });
    }

    case 'zalo_remove_reminder': {
      const { threadId, threadType } = requireThread(a);
      guardThread(guard, ownerUid, threadId, threadType);
      const reminderId = String(a.reminderId || '').trim();
      if (!reminderId) throw new Error('thieu reminderId');
      return bridgeCall('invoke', {
        method: 'removeReminder',
        args: [reminderId, threadId, threadType],
        threadId,
        threadType,
      });
    }

    case 'zalo_create_poll': {
      const groupId = String(a.groupId || '').trim();
      if (!groupId) throw new Error('thieu groupId (ID nhom tao poll)');
      guardThread(guard, ownerUid, groupId, 1);
      const question = String(a.question || '').trim();
      if (!question) throw new Error('thieu question (cau hoi tham do)');
      const options = Array.isArray(a.options) ? a.options.map((o) => String(o ?? '').trim()) : [];
      if (options.length < 2) throw new Error('poll can it nhat 2 lua chon (options)');
      if (options.some((o) => !o)) throw new Error('moi lua chon trong options phai la chuoi khong rong');
      const pollOptions = { question, options };
      if (a.expiredTime != null) {
        const exp = Number(a.expiredTime);
        if (!Number.isFinite(exp) || exp < 0) throw new Error('expiredTime phai la epoch mili-giay (>= 0; 0 = khong het han)');
        pollOptions.expiredTime = exp;
      }
      for (const f of ['allowMultiChoices', 'allowAddNewOption', 'hideVotePreview', 'isAnonymous']) {
        if (a[f] !== undefined) pollOptions[f] = Boolean(a[f]);
      }
      return bridgeCall('invoke', {
        method: 'createPoll',
        args: [pollOptions, groupId],
        threadId: groupId,
        threadType: 1,
      });
    }

    case 'zalo_vote_poll': {
      const { threadId, threadType } = requireThread(a);
      if (threadType !== 1) throw new Error('vote poll chi co trong nhom (threadType phai la 1)');
      guardThread(guard, ownerUid, threadId, threadType);
      const pollId = Number(a.pollId);
      if (!Number.isFinite(pollId)) throw new Error('pollId phai la so');
      let optionIds = a.optionIds;
      if (typeof optionIds === 'number' || typeof optionIds === 'string') optionIds = [Number(optionIds)];
      if (!Array.isArray(optionIds) || optionIds.some((v) => !Number.isFinite(Number(v)))) {
        throw new Error('optionIds phai la 1 id (so) hoac mang cac id; mang rong = bo vote');
      }
      optionIds = optionIds.map((v) => Number(v));
      return bridgeCall('invoke', {
        method: 'votePoll',
        args: [pollId, optionIds],
        threadId,
        threadType,
      });
    }

    case 'zalo_get_poll': {
      const { threadId, threadType } = requireThread(a);
      if (threadType !== 1) throw new Error('xem poll chi co trong nhom (threadType phai la 1)');
      guardThread(guard, ownerUid, threadId, threadType);
      const pollId = Number(a.pollId);
      if (!Number.isFinite(pollId)) throw new Error('pollId phai la so');
      return bridgeCall('invoke', {
        method: 'getPollDetail',
        args: [pollId],
        threadId,
        threadType,
      });
    }

    case 'zalo_send_friend_request': {
      const userId = String(a.userId || '').trim();
      if (!userId) throw new Error('thieu userId (UID cua nguoi can ket ban — tra bang zalo_find_user_by_name, khong doan UID tu ten)');
      // Khong co thread that: dung DM voi chinh nguoi do (threadType 0) CHI DE
      // guard (owner-only + nhip gui); cau noi khong dung thread nay cho
      // sendFriendRequest (zca-js: sendFriendRequest(message, userId)).
      guardThread(guard, ownerUid, userId, 0);
      const message = String(a.message ?? 'Xin chào, mình kết bạn nhé!').trim() || 'Xin chào, mình kết bạn nhé!';
      if (message.length > 200) throw new Error('message qua 200 ky tu');
      return bridgeCall('invoke', {
        method: 'sendFriendRequest',
        args: [message, userId],
        threadId: userId,
        threadType: 0,
      });
    }

    default:
      throw new Error(`tool tuong tac khong ton tai: ${name}`);
  }
}
