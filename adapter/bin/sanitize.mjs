/**
 * sanitize.mjs — pure: che PII + chống injection cho text đưa vào prompt soạn nháp.
 *
 * Port từ source review (02-review-ai.md Đ6):
 *   - promptPrivacy.ts: che SĐT / email / số giấy tờ TRƯỚC khi đưa vào prompt LLM.
 *   - promptInjectionGuard.ts: làm nhẹ text dữ liệu chứa `[` đầu dòng / `<<<`.
 *
 * Quy tắc che (theo plan đợt 1+2, P1.2):
 *   - SĐT VN: giữ 3 số đầu + 2 số cuối, còn lại `*`
 *     (vd. 0912345678 -> 085*****99; +84... được chuẩn hoá về dạng 0... trước khi che).
 *   - Email: giữ 1 ký tự đầu + `***@domain` (vd. nguyen.van.a@gmail.com -> n***@gmail.com).
 *   - Số giấy tờ (CCCD 12 số trần, CMND/CCCD có nhãn, hộ chiếu có nhãn, số thẻ
 *     13–19 số): che giữa, giữ đầu + cuối.
 *   - Text chứa `[` đầu dòng (dáng tiêu đề khối hệ thống) hoặc `<<<`/`>>>` thì
 *     escape sang ký tự fullwidth / ‹ › — không xoá chữ, không đổi nghĩa.
 *
 * Cố ý KHÔNG che dãy số dài chung chung (UID, msg_id) — chỉ che khi có nhãn
 * giấy tờ hoặc đúng dạng CCCD 12 số bắt đầu bằng 0 (SĐT VN tối đa 11 số nên
 * không đụng nhau). Tên hiển thị / UID được giữ nguyên: AI cần xưng hô.
 *
 * Hàm thuần, không import DB/service. Dùng cho đầu ra của P1.1 (zalo_reply_context)
 * trước khi ghép vào prompt soạn nháp.
 */

/** SĐT VN: +84 / 0 + 9-10 chữ số, cho phép phân tách space . - */
const PHONE_RE = /(?:\+?84|0)(?:[\s.\-]?\d){9,10}/g;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
/**
 * Số giấy tờ khi có nhãn đứng trước (tránh phá UID/msg id). Cho phép tối đa 20 ký tự
 * không phải số giữa nhãn và số; hộ chiếu VN = 1-2 chữ + 7-8 số.
 */
const ID_DOC_LABEL_RE =
  /\b(?:cccd|cmnd|cmt|chứng minh|căn cước|hộ chiếu|passport)(?![A-Za-z])[^\d\n]{0,20}?([A-Za-z]{0,2}\d[\d\s.\-]{5,14}\d)/gi;
/** CCCD 12 số trần (bắt đầu bằng 0 + mã tỉnh) — SĐT VN tối đa 11 số nên không đụng nhau. */
const CCCD_BARE_RE = /(?<!\d)0\d{11}(?!\d)/g;
/** Số thẻ 13–19 chữ số (cho phép space/dash giữa các nhóm, vd. 1234 5678 9012 3456). */
const CARD_RE = /(?<!\d)(?:\d[\s\-]?){13,19}(?!\d)/g;

/** Dòng chỉ gồm `[…]` dài 3–80 ký tự: dáng tiêu đề khối hệ thống. */
const HEADER_LINE_RE = /^([ \t]*)\[(?=[^\]\n]{3,80}\][ \t]*$)/gm;

/**
 * Che một chuỗi chữ số: giữ `head` số đầu + `tail` số cuối, giữa là `*`.
 * Ký tự phân tách (space / . / -) bên trong bị bỏ — kết quả là một chuỗi liền.
 */
export function maskDigits(digits, head = 3, tail = 2) {
  const d = String(digits ?? '').replace(/\D/g, '');
  if (d.length <= head + tail) return '*'.repeat(d.length);
  return d.slice(0, head) + '*'.repeat(d.length - head - tail) + d.slice(-tail);
}

/** Che SĐT trong text. Trả { text, count }. */
export function maskPhone(text) {
  let count = 0;
  const out = String(text ?? '').replace(PHONE_RE, (m) => {
    count++;
    // Chuẩn hoá +84... về dạng 0... rồi che: giữ 3 đầu + 2 cuối.
    const digits = m.replace(/\D/g, '').replace(/^84/, '0');
    return maskDigits(digits, 3, 2);
  });
  return { text: out, count };
}

/** Che email trong text: giữ 1 ký tự đầu + `***@domain`. Trả { text, count }. */
export function maskEmail(text) {
  let count = 0;
  const out = String(text ?? '').replace(EMAIL_RE, (m) => {
    count++;
    const at = m.indexOf('@');
    return `${m[0]}***@${m.slice(at + 1)}`;
  });
  return { text: out, count };
}

/** Che số giấy tờ / số thẻ trong text. Trả { text, count }. */
export function maskId(text) {
  let count = 0;
  let out = String(text ?? '');
  // 1. Số giấy tờ có nhãn — giữ lại phần nhãn, chỉ che phần số.
  out = out.replace(ID_DOC_LABEL_RE, (m, digits) => {
    count++;
    const label = m.slice(0, m.length - String(digits).length);
    return `${label}${maskDigits(digits, 3, 2)}`;
  });
  // 2. CCCD 12 số trần.
  out = out.replace(CCCD_BARE_RE, (m) => {
    count++;
    return maskDigits(m, 3, 2);
  });
  // 3. Số thẻ 13–19 số: giữ 4 đầu + 4 cuối (dạng thẻ quen thuộc).
  out = out.replace(CARD_RE, (m) => {
    const digits = m.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) return m;
    count++;
    return maskDigits(digits, 4, 4);
  });
  return { text: out, count };
}

/**
 * Làm nhẹ văn bản dữ liệu trước khi ghép vào prompt: `[` mở đầu dòng-tiêu-đề
 * -> `［` (fullwidth), `<<<` -> `‹‹‹`, `>>>` -> `›››`. Không xoá chữ.
 */
export function escapeInjection(text) {
  if (!text) return '';
  return String(text)
    .replace(HEADER_LINE_RE, '$1［')
    .replace(/<<</g, '‹‹‹')
    .replace(/>>>/g, '›››');
}

/**
 * Che PII trong 1 đoạn text trước khi đưa vào prompt.
 * Thứ tự: giấy tờ -> SĐT -> email -> escape injection.
 * (Giấy tờ trước SĐT để "cccd 012345678901" không bị SĐT cắt trước.)
 * Trả { text, counts: { phone, email, idDoc } }.
 */
export function sanitizeText(text, opts = {}) {
  const counts = { phone: 0, email: 0, idDoc: 0 };
  let out = String(text ?? '');

  const idRes = maskId(out);
  out = idRes.text;
  counts.idDoc = idRes.count;

  const phRes = maskPhone(out);
  out = phRes.text;
  counts.phone = phRes.count;

  const emRes = maskEmail(out);
  out = emRes.text;
  counts.email = emRes.count;

  if (opts.escapeInjection !== false) out = escapeInjection(out);

  return { text: out, counts };
}

export default sanitizeText;
