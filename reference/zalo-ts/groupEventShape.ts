/**
 * groupEventShape.ts — đọc `group_event` của zca-js 2.1.2 (`{ type, act, data, threadId }`) — thuần, test được.
 * - `groupEventKind`: zca-js trả `type = 'unknown'` cho act nó chưa biết ⇒ dùng act gốc để nhật ký không mất tên (Z12).
 * - `groupEventLogLine`: dòng log cấu trúc, KHÔNG tên/uid/avatar/tên nhóm — log nằm trên đĩa, payload chứa người thứ ba (Z10).
 * - `removedTopicId`: ghi chú/bảng tin bị xoá (`remove_board`, `remove_topic`) ⇒ id để bỏ ghim `note_<id>` (Z11).
 */

const ACT_RE = /[^a-z0-9_]/g;

export function groupEventKind(event: any): string {
    const type = typeof event?.type === 'string' ? event.type : '';
    if (type && type !== 'unknown') return type;
    const act = typeof event?.act === 'string' ? event.act : '';
    return act.toLowerCase().replace(ACT_RE, '_');
}

export function groupEventLogLine(event: any, groupId: string): string {
    const d = event?.data ?? {};
    const parts = [`act=${groupEventKind(event) || '?'}`, `group=${groupId ? `…${String(groupId).slice(-4)}` : '?'}`];
    if (Array.isArray(d.updateMembers)) parts.push(`members=${d.updateMembers.length}`);
    else if (Array.isArray(d.uids)) parts.push(`members=${d.uids.length}`);
    if (d.subType !== undefined && d.subType !== null) parts.push(`sub=${Number(d.subType)}`);
    if (d.totalPending !== undefined && d.totalPending !== null) parts.push(`pending=${Number(d.totalPending)}`);
    return parts.join(' ');
}

const REMOVE_TOPIC_ACTS = new Set(['remove_board', 'remove_topic']);

export function removedTopicId(eventType: string, data: any): string | null {
    if (!REMOVE_TOPIC_ACTS.has(eventType) || !data || typeof data !== 'object') return null;
    const raw = data.groupTopic?.id ?? data.topic?.id ?? data.topicId;
    if (raw === undefined || raw === null || raw === '') return null;
    return String(raw);
}
