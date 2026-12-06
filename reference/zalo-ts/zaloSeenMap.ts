import { extractSeen, type EventLogRow } from '../crm/uid/uidCapture';
import type { DbExecutor } from '../database/core/DbExecutor';

export interface DmSeenUpdate {
  threadId: string;
  msgIds: string[];
  state: 'read';
  readAt: number;
}

export interface MappedZaloSeenEvents {
  dmUpdates: DmSeenUpdate[];
  eventLogs: EventLogRow[];
}

function uniqMsgIds(data: any): string[] {
  const ids = [data?.msgId, data?.realMsgId, data?.cliMsgId]
    .map((x: any) => (x === undefined || x === null ? '' : String(x).trim()))
    .filter(Boolean);
  return [...new Set(ids)];
}

/**
 * Z1: Chuẩn hoá sự kiện `seen_messages` từ zca-js:
 * - Với hội thoại 1-1 (`type !== 1` và không có `seenUids`): trả `dmUpdates` để cập nhật `messages.read_at` + `delivery_state = 'read'`
 *   đồng thời trả `eventLogs` cho nhật ký `zalo_event_log`.
 * - Với nhóm (`type === 1` hoặc có `seenUids`): ghi nhận từng thành viên vào `eventLogs` (`zalo_event_log`).
 */
export function mapZaloSeenEvents(
  _ownerZaloId: string,
  raw: any,
  now: number = Date.now(),
): MappedZaloSeenEvents {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const dmUpdates: DmSeenUpdate[] = [];
  const eventLogs: EventLogRow[] = [];

  for (const evt of list) {
    if (!evt || typeof evt !== 'object') continue;
    const d = evt.data || {};
    const isGroup = evt.type === 1 || Array.isArray(d.seenUids);
    const logs = extractSeen(evt);
    for (const l of logs) {
      eventLogs.push({ ...l, at: l.at ?? now });
    }
    if (!isGroup) {
      const threadId = String(evt.threadId || d.idTo || '').trim();
      const msgIds = uniqMsgIds(d);
      if (threadId && msgIds.length > 0) {
        dmUpdates.push({
          threadId,
          msgIds,
          state: 'read',
          readAt: now,
        });
      }
    }
  }

  return { dmUpdates, eventLogs };
}

/**
 * Z1 backfill: Đồng bộ các sự kiện `seen` đã có trong `zalo_event_log` sang `messages.read_at` / `delivery_state = 'read'`
 * cho các tin nhắn gửi đi (`is_sent = 1`) khớp `msg_id = ref_id` hoặc cũ hơn trong cùng thread 1-1.
 */
export function backfillMessagesReadAtFromSeenLog(
  db: Pick<DbExecutor, 'run'>,
  ownerZaloId: string,
): void {
  if (!ownerZaloId) return;
  // 1. Khớp trực tiếp msg_id = ref_id
  db.run(
    `UPDATE messages
        SET delivery_state = 'read',
            read_at = COALESCE(read_at, (
              SELECT MAX(e.at) FROM zalo_event_log e
               WHERE e.owner_zalo_id = messages.owner_zalo_id
                 AND e.thread_id = messages.thread_id
                 AND e.kind = 'seen'
                 AND e.ref_id = messages.msg_id
            ))
      WHERE owner_zalo_id = ?
        AND is_sent = 1
        AND COALESCE(delivery_state, '') <> 'read'
        AND EXISTS (
          SELECT 1 FROM zalo_event_log e
           WHERE e.owner_zalo_id = messages.owner_zalo_id
             AND e.thread_id = messages.thread_id
             AND e.kind = 'seen'
             AND e.ref_id = messages.msg_id
        )`,
    [ownerZaloId],
  );
  // 2. Lan về các tin gửi đi cũ hơn trong hội thoại 1-1 (thread_type = 0) trước thời điểm seen cuối cùng
  db.run(
    `UPDATE messages
        SET delivery_state = 'read',
            read_at = COALESCE(read_at, (
              SELECT MAX(e.at) FROM zalo_event_log e
               WHERE e.owner_zalo_id = messages.owner_zalo_id
                 AND e.thread_id = messages.thread_id
                 AND e.kind = 'seen'
                 AND e.thread_type = 0
            ))
      WHERE owner_zalo_id = ?
        AND is_sent = 1
        AND COALESCE(delivery_state, '') <> 'read'
        AND timestamp <= (
          SELECT MAX(e.at) FROM zalo_event_log e
           WHERE e.owner_zalo_id = messages.owner_zalo_id
             AND e.thread_id = messages.thread_id
             AND e.kind = 'seen'
             AND e.thread_type = 0
        )`,
    [ownerZaloId],
  );
}
