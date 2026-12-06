/**
 * deliveryState.ts — pure: map event `delivered_messages` / `seen_messages`
 * của zca-js thành cập nhật trạng thái giao/đọc cho bảng `messages`.
 * Xem docs/plans/chatlog-retention-plan.md Step 2 (delivery/read state).
 */

export type DeliveryState = 'sent' | 'delivered' | 'read';

export interface DeliveryUpdate {
  threadId: string;
  msgIds: string[];
  /** Chỉ 2 trạng thái listener có thể phát ra. */
  state: 'delivered' | 'read';
}

function uniqIds(data: any): string[] {
  const ids = [data?.msgId, data?.realMsgId]
    .map((x: any) => (x === undefined || x === null ? '' : String(x)))
    .filter(Boolean);
  return [...new Set(ids)];
}

/** `seen_messages` → trạng thái 'read'. */
export function parseSeenEvent(event: any): DeliveryUpdate | null {
  if (!event) return null;
  const d = event.data || {};
  const threadId = String(event.threadId || d.groupId || d.idTo || '');
  const msgIds = uniqIds(d);
  if (!threadId || msgIds.length === 0) return null;
  return { threadId, msgIds, state: 'read' };
}

/** `delivered_messages` → 'delivered', hoặc 'read' nếu payload báo đã seen. */
export function parseDeliveredEvent(event: any): DeliveryUpdate | null {
  if (!event) return null;
  const d = event.data || {};
  const threadId = String(event.threadId || d.groupId || '');
  const msgIds = uniqIds(d);
  if (!threadId || msgIds.length === 0) return null;
  const seen = !!d.seen || (Array.isArray(d.seenUids) && d.seenUids.length > 0);
  return { threadId, msgIds, state: seen ? 'read' : 'delivered' };
}
