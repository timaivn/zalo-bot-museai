/**
 * zaloFatalState.ts — nhớ tài khoản Zalo đã rớt vì lỗi KHÔNG tự hồi phục được (U3): auth hết hạn / đăng nhập nơi khác.
 * ZaloLoginHelper phân loại lỗi này (fatal-auth / fatal-duplicate) nhưng chỉ ghi `listener_active=0` — chỉ báo sức khoẻ không có
 * cách biết lý do nên hiện "offline" (tự khỏi) thay vì "dead" (cần quét QR). Trong RAM: khởi động lại thì lần đăng nhập đầu sẽ phân loại lại.
 */
export type ZaloFatalKind = 'auth' | 'duplicate';

const state = new Map<string, ZaloFatalKind>();

export function markZaloFatal(zaloId: string, kind: ZaloFatalKind): void {
    if (zaloId) state.set(zaloId, kind);
}

/** Gọi khi (re)connect thành công hoặc tài khoản bị gỡ. */
export function clearZaloFatal(zaloId: string): void {
    state.delete(zaloId);
}

export function getZaloFatal(zaloId: string): ZaloFatalKind | undefined {
    return state.get(zaloId);
}

/** Probe cho `buildAccountHealth`. */
export function zaloFatalProbe(zaloId: string): { authExpired: boolean; duplicateElsewhere: boolean } {
    const k = state.get(zaloId);
    return { authExpired: k === 'auth', duplicateElsewhere: k === 'duplicate' };
}
