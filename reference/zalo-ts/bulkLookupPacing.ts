/**
 * bulkLookupPacing.ts — thuần: nhịp tra SĐT → UID Zalo hàng loạt từ UI (CRM2-17).
 *
 * Modal "Thêm liên hệ theo SĐT" gọi `findUser` + `getUserInfo` liên tiếp chỉ nghỉ 500ms và
 * bỏ qua ThrottlePolicy của hàng đợi chiến dịch — tra số lạ hàng loạt là tín hiệu spam với Zalo.
 */

import { LOOKUP_LIMIT_CODES } from '../crm/ThrottlePolicy';

export const BULK_LOOKUP_MAX = 50;
const MIN_DELAY_MS = 2000;
const MAX_DELAY_MS = 5000;

export function lookupDelayMs(rand: () => number = Math.random): number {
  return Math.round(MIN_DELAY_MS + (MAX_DELAY_MS - MIN_DELAY_MS) * rand());
}

export function capLookupList(phones: string[]): { take: string[]; skipped: number } {
  const take = phones.slice(0, BULK_LOOKUP_MAX);
  return { take, skipped: Math.max(0, phones.length - take.length) };
}

// Cùng tinh thần `ThrottlePolicy.RATE_LIMIT_*` nhưng hẹp hơn: "không tìm thấy" là kết quả bình thường.
const LIMIT_CODES = new Set(LOOKUP_LIMIT_CODES);
const LIMIT_HINTS = /quá nhanh|thử lại sau|tạm thời|too many|rate|limit|spam|bị chặn|blocked/i;

export function isLookupRateLimited(res: any): boolean {
  if (!res || res.success !== false) return false;
  const err = res.error;
  const code = Number(err?.code ?? err?.errorCode ?? err?.error_code ?? res.errorCode);
  if (Number.isFinite(code) && LIMIT_CODES.has(code)) return true;
  const msg = typeof err === 'string' ? err : String(err?.message || '');
  return LIMIT_HINTS.test(msg);
}
