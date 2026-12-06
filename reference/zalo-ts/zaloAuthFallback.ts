/**
 * `zaloIpc.resolveZaloId` có fallback "chỉ 1 connection Zalo ⇒ dùng nó" cho auth
 * thiếu cookie. Account OA/Facebook không bao giờ có cookie Zalo nên rơi vào
 * fallback và chạy API Zalo cá nhân dưới danh nghĩa nick khác (lỗi cũ: tab
 * Tìm kiếm CRM của OA hiện gợi ý kết bạn + "Kết bạn" của nick cá nhân).
 */
export function allowSingleConnectionFallback(
    explicitAccountId: string,
    explicitChannel: string | null | undefined,
    onlyConnectionId: string,
): boolean {
    if (!explicitAccountId || explicitAccountId === onlyConnectionId) return true;
    if (!explicitChannel) return true;
    return explicitChannel === 'zalo';
}

/**
 * Kênh IPC gửi đi / tải lên / chuyển tiếp phải biết CHÍNH XÁC nick Zalo gửi (Invariant 35): auth không cookie
 * và không accountId ⇒ từ chối, không mượn "connection duy nhất". getUserInfo cũng strict (hydrate nền).
 */
export function requiresStrictZaloAccount(channel: string): boolean {
    return channel === 'zalo:getUserInfo' || /^zalo:(send|upload|forward)/.test(channel);
}
