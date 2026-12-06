/**
 * friendActionPacing.ts — trần tốc độ cho hành động "mời" của tài khoản Zalo cá nhân: gửi lời kết bạn và thêm người vào nhóm (U5).
 * Đây là hành vi dễ bị Zalo khoá nhất; các đường vào (IPC, relay, node workflow) trước đây không có trần nào (hàng đợi CRM có
 * ThrottlePolicy riêng, không đi qua đây). Cửa sổ trượt theo (tài khoản, loại hành động). Con số mặc định (20/giờ, 100/ngày) chỉ là
 * điểm xuất phát, chưa có căn cứ từ Zalo — Boss chỉnh khi có số liệu thật. Trong RAM: khởi động lại thì đếm lại (chấp nhận được).
 */
export type FriendActionKind = 'friend_request' | 'add_to_group';

export interface FriendActionLimits { perHour: number; perDay: number }
export const DEFAULT_FRIEND_ACTION_LIMITS: FriendActionLimits = { perHour: 20, perDay: 100 };

const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;

export type FriendActionVerdict = { ok: true } | { ok: false; retryAfterMs: number; window: 'hour' | 'day' };

export class FriendActionLimiter {
    private hits = new Map<string, number[]>();

    constructor(private limits: FriendActionLimits = DEFAULT_FRIEND_ACTION_LIMITS) {}

    setLimits(l: FriendActionLimits): void { this.limits = l; }

    private key(account: string, kind: FriendActionKind): string { return `${account}|${kind}`; }

    private recent(account: string, kind: FriendActionKind, now: number): number[] {
        const k = this.key(account, kind);
        const kept = (this.hits.get(k) || []).filter((t) => now - t < DAY_MS);
        if (kept.length) this.hits.set(k, kept); else this.hits.delete(k);
        return kept;
    }

    /** Xét `n` lượt (thêm nhiều người vào nhóm = n). Không ghi nhận — gọi `record` sau khi cho phép. */
    check(account: string, kind: FriendActionKind, now: number, n = 1): FriendActionVerdict {
        const hits = this.recent(account, kind, now);
        const need = Math.max(1, Math.floor(n));
        const hourHits = hits.filter((t) => now - t < HOUR_MS);
        // Hết hạn đủ chỗ cho `need` lượt: lượt cũ thứ (count + need - limit) phải rời cửa sổ.
        const wait = (arr: number[], limit: number, span: number): number => arr[arr.length + need - limit - 1] + span - now;
        if (hourHits.length + need > this.limits.perHour) {
            return { ok: false, window: 'hour', retryAfterMs: need > this.limits.perHour ? HOUR_MS : Math.max(1000, wait(hourHits, this.limits.perHour, HOUR_MS)) };
        }
        if (hits.length + need > this.limits.perDay) {
            return { ok: false, window: 'day', retryAfterMs: need > this.limits.perDay ? DAY_MS : Math.max(1000, wait(hits, this.limits.perDay, DAY_MS)) };
        }
        return { ok: true };
    }

    record(account: string, kind: FriendActionKind, now: number, n = 1): void {
        const k = this.key(account, kind);
        const arr = this.recent(account, kind, now);
        for (let i = 0; i < Math.max(1, Math.floor(n)); i++) arr.push(now);
        this.hits.set(k, arr);
    }
}

/** Câu báo cho người dùng (tiếng Việt, làm tròn lên phút). */
export function friendActionBlockedMessage(kind: FriendActionKind, v: Extract<FriendActionVerdict, { ok: false }>): string {
    const what = kind === 'friend_request' ? 'gửi lời mời kết bạn' : 'thêm người vào nhóm';
    const mins = Math.max(1, Math.ceil(v.retryAfterMs / 60_000));
    const unit = v.window === 'hour' ? 'giờ' : 'ngày';
    return `Đã chạm trần ${what} trong 1 ${unit} để tránh bị Zalo khoá tài khoản — thử lại sau ~${mins} phút.`;
}
