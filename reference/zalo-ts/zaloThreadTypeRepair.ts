/**
 * zaloThreadTypeRepair.ts — sửa một lần `messages.thread_type` lệch trong cùng hội thoại Zalo (Z7, live audit 2026-10-20).
 * Nguồn lệch (đã sửa ở đường ghi): tin hệ thống 1-1 từng mặc định thread_type=1 (trước 069ec4ae) và tin mình gửi vào nhóm
 * từng ghi thread_type=0 (09/2026). Tin lệch làm thread 1-1 bị tính là "nhóm" (và ngược lại) ở báo cáo / uid_activity_day.
 * Luật: chỉ sửa khi `contacts.contact_type` khớp ĐA SỐ tin của thread ⇒ đổi tin thiểu số theo đa số; mâu thuẫn ⇒ không đoán.
 * Hoà số tin: chỉ chốt "nhóm" khi contact là group VÀ `zalo_group_info` có nhóm đó (Zalo đã trả thông tin nhóm); còn lại không đoán.
 */
import type { DbExecutor } from '../database/core/DbExecutor';

export const ZALO_THREAD_TYPE_REPAIR_KEY = 'zalo_thread_type_repair_v1';

export interface ThreadTypeMismatch {
    owner: string;
    threadId: string;
    /** thread_type đúng (0 = 1-1, 1 = nhóm); null khi conflict. */
    target: 0 | 1 | null;
    /** số tin thiểu số (sẽ đổi khi sửa được). */
    wrong: number;
    majority: number;
    conflict: boolean;
}

const MIXED_SQL = `
SELECT m.owner_zalo_id AS owner, m.thread_id AS thread_id,
       SUM(m.thread_type = 0) AS n0, SUM(m.thread_type = 1) AS n1, c.contact_type AS contact_type,
       EXISTS (SELECT 1 FROM zalo_group_info g WHERE g.owner_zalo_id = m.owner_zalo_id AND g.group_id = m.thread_id) AS known_group
  FROM messages m
  JOIN contacts c ON c.owner_zalo_id = m.owner_zalo_id AND c.contact_id = m.thread_id AND COALESCE(c.channel, 'zalo') = 'zalo'
 WHERE m.channel = 'zalo'
 GROUP BY m.owner_zalo_id, m.thread_id
HAVING n0 > 0 AND n1 > 0
 ORDER BY m.owner_zalo_id, m.thread_id`;

export function findZaloThreadTypeMismatches(db: DbExecutor): ThreadTypeMismatch[] {
    return db.query<{ owner: string; thread_id: string; n0: number; n1: number; contact_type: string | null; known_group: number }>(MIXED_SQL).map((r) => {
        const n0 = Number(r.n0) || 0;
        const n1 = Number(r.n1) || 0;
        const byContact: 0 | 1 = r.contact_type === 'group' ? 1 : 0;
        const tieIsGroup = n0 === n1 && byContact === 1 && Number(r.known_group) === 1;
        const byMajority: 0 | 1 | null = n0 > n1 ? 0 : n1 > n0 ? 1 : tieIsGroup ? 1 : null;
        const ok = byMajority !== null && byMajority === byContact;
        return {
            owner: r.owner,
            threadId: r.thread_id,
            target: ok ? byMajority : null,
            wrong: Math.min(n0, n1),
            majority: Math.max(n0, n1),
            conflict: !ok,
        };
    });
}

/** `derivedRowsRemoved`: dòng `uid_activity_day` sai phạm vi (dm↔group) của thread vừa sửa — gồm ngày biên mà rebuild giữ lại. */
export interface ThreadTypeRepairResult { fixedMessages: number; fixedThreads: number; conflicts: number; derivedRowsRemoved: number }

export function repairZaloThreadTypes(db: DbExecutor): ThreadTypeRepairResult {
    const found = findZaloThreadTypeMismatches(db);
    let fixedMessages = 0;
    let fixedThreads = 0;
    let derivedRowsRemoved = 0;
    db.transaction(() => {
        for (const m of found) {
            if (m.target === null) continue;
            fixedMessages += db.runChanges(
                `UPDATE messages SET thread_type = ? WHERE owner_zalo_id = ? AND thread_id = ? AND channel = 'zalo' AND thread_type <> ?`,
                [m.target, m.owner, m.threadId, m.target],
            );
            derivedRowsRemoved += db.runChanges(
                `DELETE FROM uid_activity_day WHERE owner_zalo_id = ? AND channel = 'zalo' AND scope_id = ? AND scope = ?`,
                [m.owner, m.threadId, m.target === 1 ? 'dm' : 'group'],
            );
            fixedThreads++;
        }
    });
    return { fixedMessages, fixedThreads, conflicts: found.filter((m) => m.conflict).length, derivedRowsRemoved };
}

/** Chạy đúng một lần (khoá `app_settings`); có tin được sửa thì gọi `rebuild` để dựng lại cache dẫn xuất (uid_activity_day). */
export function runZaloThreadTypeRepairOnce(
    db: DbExecutor,
    getSetting: (k: string) => string | null,
    setSetting: (k: string, v: string) => void,
    rebuild?: () => void,
): ThreadTypeRepairResult & { ran: boolean; rebuilt: boolean } {
    if (getSetting(ZALO_THREAD_TYPE_REPAIR_KEY) === '1') return { ran: false, fixedMessages: 0, fixedThreads: 0, conflicts: 0, derivedRowsRemoved: 0, rebuilt: false };
    const r = repairZaloThreadTypes(db);
    let rebuilt = false;
    if (r.fixedMessages > 0 && rebuild) { rebuild(); rebuilt = true; }
    setSetting(ZALO_THREAD_TYPE_REPAIR_KEY, '1');
    return { ran: true, ...r, rebuilt };
}
