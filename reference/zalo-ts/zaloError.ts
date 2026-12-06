/**
 * zaloError.ts — pure: mô tả lỗi zca-js thành 1 dòng đọc được cho log.
 *
 * Z04: `Logger.error('…', error)` ghi object Error ra file thành `{}` (Error không
 * serialize) ⇒ log thật chỉ có "zalo:getUserInfo error: {}". Luôn log qua hàm này.
 */
const MAX_LEN = 300;

function redactCookies(s: string): string {
  return s.replace(/\b(zpw_sek|zpsid|zpw_enk|__zi|_zlang|app\.event\.zalo\.me)=([^;\s]+)/gi, '$1=***');
}

export function describeZaloError(err: unknown): string {
  let out = '';
  if (typeof err === 'string') {
    out = err;
  } else if (err && typeof err === 'object') {
    const e = err as any;
    const msg = String(e.message || e.error_message || e.errorMessage || '').trim();
    const code = e.code ?? e.error_code ?? e.errorCode;
    const hasCode = code !== undefined && code !== null && code !== '';
    if (e.name && e.name !== 'Error' && hasCode) out = `${e.name}(${code}): ${msg}`;
    else if (hasCode) out = `code=${code}: ${msg}`;
    else out = msg;
  }
  out = redactCookies(out.trim());
  if (!out) return 'Unknown error';
  return out.length > MAX_LEN ? out.slice(0, MAX_LEN - 1) + '…' : out;
}
