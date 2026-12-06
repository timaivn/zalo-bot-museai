/**
 * friendActionGuard.ts — nối `FriendActionLimiter` với cờ `zalo_friend_action_cap` (U5). Mọi đường gửi kết bạn / thêm nhóm
 * (ZaloService cho IPC + relay, hai node workflow) gọi `guardFriendAction` TRƯỚC khi gọi API; cờ TẮT ⇒ không làm gì (như cũ).
 */
import { isFlagOn } from '../settings/FeatureFlagService';
import { FriendActionLimiter, friendActionBlockedMessage, type FriendActionKind } from './friendActionPacing';

export const FRIEND_ACTION_CAP_FLAG = 'zalo_friend_action_cap';

const limiter = new FriendActionLimiter();

/** Ném Error (tiếng Việt, có số phút chờ) khi chạm trần; ngược lại ghi nhận `n` lượt rồi cho đi tiếp. */
export function guardFriendAction(account: string, kind: FriendActionKind, n = 1, now = Date.now()): void {
    if (!isFlagOn(FRIEND_ACTION_CAP_FLAG)) return;
    const acc = account || 'unknown';
    const v = limiter.check(acc, kind, now, n);
    if (v.ok === false) throw new Error(friendActionBlockedMessage(kind, v));
    limiter.record(acc, kind, now, n);
}

/** Chỉ cho test. */
export function __resetFriendActionGuardForTest(): void {
    limiter.setLimits({ perHour: 20, perDay: 100 });
    (limiter as unknown as { hits: Map<string, number[]> }).hits.clear();
}
