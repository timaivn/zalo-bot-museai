/**
 * cookieExpiry.ts — pure: parse expiry của cookie Zalo (định dạng
 * `JSON.stringify(jar.serializeSync())` của tough-cookie, dùng bởi zca-js).
 * Xem docs/plans/zalo-session-supervisor-plan.md Step 1.
 *
 * Dùng để cảnh báo `zpw_sek`/`zpsid` sắp hết hạn (cần quét QR lại) mà không
 * cần đọc DB hay phụ thuộc runtime.
 */

export interface CookieExpiryInfo {
  name: string;
  /** epoch ms, hoặc null nếu cookie phiên / không có hạn. */
  expiresAt: number | null;
  /** Số ngày còn lại (âm = đã hết), null nếu không xác định được hạn. */
  daysLeft: number | null;
}

const DAY_MS = 24 * 3600_000;

function toEpochMs(expires: any, maxAge: any, now: number): number | null {
  if (typeof expires === 'string') {
    const t = expires.trim();
    if (!t || t === 'Infinity' || t.toLowerCase() === 'session') return null;
    const parsed = Date.parse(t);
    return isNaN(parsed) ? null : parsed;
  }
  if (typeof expires === 'number' && isFinite(expires)) {
    // tough-cookie serialize: `expires` là ISO string; nếu là số (epoch giây/ms)
    return expires > 1e12 ? expires : expires * 1000;
  }
  // maxAge (giây) — chỉ dùng khi không có `expires` tuyệt đối
  const ma = Number(maxAge);
  if (isFinite(ma) && ma > 0) return now + ma * 1000;
  return null;
}

/** Parse danh sách cookie (JSON string hoặc mảng) → thông tin hạn. */
export function parseCookieExpiries(cookiesJson: string, now: number = Date.now()): CookieExpiryInfo[] {
  let arr: any;
  try {
    arr = typeof cookiesJson === 'string' ? JSON.parse(cookiesJson) : cookiesJson;
  } catch {
    return [];
  }
  if (!Array.isArray(arr)) return [];
  const out: CookieExpiryInfo[] = [];
  for (const c of arr) {
    if (!c || typeof c !== 'object') continue;
    const name = String(c.key ?? c.name ?? '');
    if (!name) continue;
    const expiresAt = toEpochMs(c.expires, c.maxAge, now);
    out.push({
      name,
      expiresAt,
      daysLeft: expiresAt === null ? null : Math.round(((expiresAt - now) / DAY_MS) * 100) / 100,
    });
  }
  return out;
}

/**
 * Số ngày còn lại của cookie sắp hết nhất trong danh sách `names`
 * (mặc định `zpw_sek`, `zpsid`). null nếu không cookie nào có hạn xác định.
 */
export function soonestExpiryDays(
  cookiesJson: string,
  names: string[] = ['zpw_sek', 'zpsid'],
  now: number = Date.now(),
): number | null {
  const wanted = new Set(names);
  const infos = parseCookieExpiries(cookiesJson, now).filter(i => wanted.has(i.name) && i.daysLeft !== null);
  if (infos.length === 0) return null;
  return Math.min(...infos.map(i => i.daysLeft as number));
}
