/**
 * messageDecoration.ts — pure: build the `quote` / `mentions` payload for a
 * Zalo `api.sendMessage`. See docs/AI_ASSISTANT_CONTEXT_PLAN.md Feature 3.
 *
 * zca-js shapes (node_modules/zca-js/dist/apis/sendMessage.d.ts):
 *   SendMessageQuote = { content, msgType, propertyExt, uidFrom, msgId, cliMsgId, ts, ttl }
 *   Mention          = { pos, uid, len }
 */

export interface QuoteSource {
  msgId?: string;
  cliMsgId?: string | number;
  fromId?: string;
  uidFrom?: string;
  content?: any;        // original message content (string or object)
  rawContent?: any;
  propertyExt?: any;
  rawMsgType?: string | number;
  msgType?: string | number;
  timestamp?: number;
  ts?: number;
  ttl?: number;
}

export interface SendMessageQuoteLike {
  content: any;
  msgType: string | number;
  propertyExt: any;
  uidFrom: string;
  msgId: string;
  cliMsgId: string | number;
  ts: number;
  ttl: number;
}

/** Build a quote payload from a trigger context (or a DB row). Returns
 *  undefined when the source lacks the ids needed to quote — caller then
 *  sends without a quote rather than dropping the reply. */
export function buildQuote(src: QuoteSource | null | undefined): SendMessageQuoteLike | undefined {
  if (!src) return undefined;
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

export interface MentionLike {
  pos: number;
  uid: string;
  len: number;
}

/**
 * Prefix "@Name " to `text` and return the matching mention span.
 * Strips a leading literal "@Name" the model already wrote (avoids double @).
 * `len` counts code points (`[...tag].length`) — matches how zca-js emits
 * TMention for Vietnamese names.
 * ponytail: code-point count; an astral char (emoji) in a display name would
 * be off by one — upgrade to a UTF-16-unit count if that ever shows up.
 */
export function applyMention(
  text: string,
  who: { senderId?: string; senderName?: string },
): { msg: string; mentions?: MentionLike[] } {
  let body = String(text || '');
  const name = String(who.senderName || '').trim();
  const uid = String(who.senderId || '').trim();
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
