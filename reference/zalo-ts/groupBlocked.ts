/**
 * groupBlocked.ts — pure: đọc danh sách thành viên bị chặn khỏi nhóm Zalo (FR-25).
 * zca-js `getGroupBlockedMember` trả `{ blocked_members: [{id, dName, zaloName, avatar, …}], has_more }`;
 * IPC bọc thành `{ success, response }`.
 */
export interface BlockedMember { id: string; name: string; avatar: string }

export function parseBlockedMembers(res: any): { members: BlockedMember[]; hasMore: boolean } {
    const data = res?.response ?? res;
    const list = Array.isArray(data?.blocked_members) ? data.blocked_members : [];
    const members: BlockedMember[] = [];
    for (const m of list) {
        const id = String(m?.id ?? '').trim();
        if (!id) continue;
        members.push({ id, name: String(m?.dName || m?.zaloName || id), avatar: String(m?.avatar || m?.avatar_25 || '') });
    }
    return { members, hasMore: !!data?.has_more };
}
