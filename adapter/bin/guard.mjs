/**
 * Lớp chặn gửi của adapter Zalo (P1, theo file 13 §A12).
 *
 * Vì sao cần lớp này trong adapter (không trông chờ cầu nối):
 * - Cầu nối tin auth do client tự khai (`authorizeBridgeCommand` chỉ kiểm
 *   `auth.actorUid/actorRole` do chính WS client gửi); token chỉ chứng
 *   thực "được nối", không chứng thực actor.
 * - `ZALO_DM_POLICY=owner-only` trong `.env` hiện KHÔNG được thực thi ở
 *   đâu trong stack đang chạy (lớp chặn DM thứ hai `dm-rules.js` đang tắt
 *   vì không có `permissions.json`; xem file 13 §A12).
 * - `sendMessage`/`sendVoice`/… là public side-effect ở cầu: chỉ cần
 *   cùng thread là qua. Nên adapter phải tự kiểm tra TRƯỚC khi gọi cầu.
 *
 * Quy tắc của lớp này (đọc từ `.env` lúc chạy, xem server.mjs):
 * 1. Chỉ chủ nhân được gửi: actorUid phải bằng UID trong
 *    `ZALO_ALLOWED_USERS` (mục đầu).
 * 2. Nhóm: chỉ nhóm nằm trong danh sách cho phép gửi (mặc định chỉ nhóm
 *    Tesst; đổi bằng `ZALO_SEND_GROUP_ALLOWLIST`, dạng "id1,id2").
 *    Giá trị đặc biệt `*` = mở hết mọi nhóm (phương án B, duyệt 08/12:
 *    full quyền gửi, vẫn duyệt từng nội dung trước khi gửi).
 * 3. Nhắn riêng (threadType 0): bot = tài khoản cá nhân của chính chủ
 *    nhân nên mọi DM đều là hội thoại riêng CỦA CHỦ — qua kiểm tra
 *    thread, nhưng vẫn qua nhịp + chống nhắn dồn, và mọi tin gửi thật
 *    vẫn cần duyệt đúng nội dung trước (quy tắc đứng của run). Có thể
 *    siết thêm bằng `ZALO_SEND_DM_ALLOWLIST` (dạng "id1,id2"): khi đặt
 *    biến này thì chỉ DM trong danh sách mới được gửi.
 * 4. Nhịp gửi (khớp cầu nối): token bucket 5 burst, nạp 1 token mỗi
 *    3 giây (20 tin/phút). Chống nhắn dồn: ≥6 lần gửi trong 15 giây →
 *    im 90 giây (khớp poll-inbox.py + `ZALO_FLOOD_*`).
 *
 * Lớp này chỉ chặn GỬI. Công cụ đọc không qua lớp này: cầu nối đã đòi
 * quyền owner cho hàm đọc cần owner, và dữ liệu đọc là kho của chính
 * chủ nhân, người gọi là chủ nhân (Muse).
 *
 * Hàm thuần (không I/O, không gọi Zalo) nên kiểm chứng được bằng test
 * đơn vị mà không gửi tin nào — xem /tmp/test-guard.mjs khi chạy P1.
 */

export function createTokenBucket({ capacity = 5, refillMs = 3000, now = () => Date.now() } = {}) {
  let tokens = capacity;
  let lastRefill = now();
  return {
    tryTake() {
      const t = now();
      const elapsed = t - lastRefill;
      if (elapsed > 0) {
        tokens = Math.min(capacity, tokens + Math.floor(elapsed / refillMs));
        lastRefill = t;
      }
      if (tokens >= 1) {
        tokens -= 1;
        return true;
      }
      return false;
    },
    tokensLeft() {
      const t = now();
      const elapsed = t - lastRefill;
      if (elapsed <= 0) return tokens;
      return Math.min(capacity, tokens + Math.floor(elapsed / refillMs));
    },
  };
}

export function createSendGuard({
  ownerUid,
  groupAllowlist = new Set(),
  dmAllowlist = null, // null = mọi DM của chủ nhân đều qua; Set = chỉ DM trong danh sách
  rateBurst = 5,
  rateIntervalMs = 3000,
  floodThreshold = 6,
  floodWindowMs = 15000,
  floodMuteMs = 90000,
  now = () => Date.now(),
} = {}) {
  const owner = String(ownerUid || '');
  const bucket = createTokenBucket({ capacity: rateBurst, refillMs: rateIntervalMs, now });
  const sendTimes = []; // ms của các lần gửi đã qua, chỉ giữ trong cửa sổ flood
  let quietUntil = 0;

  function assertSendAllowed({ actorUid, threadId, threadType }) {
    if (!owner) throw new Error('guard: not_configured — thieu UID chu nhan (ZALO_ALLOWED_USERS)');
    if (String(actorUid || '') !== owner) {
      throw new Error('guard: not_owner — chi chu nhan duoc gui');
    }
    const tid = String(threadId || '');
    const tt = Number(threadType);
    if (!tid) throw new Error('guard: missing_thread — thieu threadId');
    if (tt !== 0 && tt !== 1) {
      throw new Error('guard: bad_thread_type — threadType phai la 0 (rieng) hoac 1 (nhom)');
    }
    // '*' trong allowlist = mo het moi nhom (phuong an B, duyet 08/12).
    if (tt === 1 && !groupAllowlist.has('*') && !groupAllowlist.has(tid)) {
      throw new Error('guard: group_not_allowed — nhom chua duyet gui (chi nhom trong danh sach cho phep)');
    }
    if (tt === 0 && dmAllowlist && !dmAllowlist.has(tid)) {
      throw new Error('guard: dm_not_allowed — DM chua duyet gui (chi DM trong danh sach cho phep)');
    }
    const t = now();
    if (t < quietUntil) {
      throw new Error(`guard: burst_quiet — dang im ${Math.ceil((quietUntil - t) / 1000)} giay sau dot gui don`);
    }
    if (!bucket.tryTake()) {
      throw new Error('guard: rate_limited — het luot gui (5 burst, 20 tin/phut)');
    }
    while (sendTimes.length && sendTimes[0] <= t - floodWindowMs) sendTimes.shift();
    sendTimes.push(t);
    if (sendTimes.length >= floodThreshold) quietUntil = t + floodMuteMs;
    return { allowed: true, threadId: tid, threadType: tt };
  }

  return { assertSendAllowed, bucket };
}
