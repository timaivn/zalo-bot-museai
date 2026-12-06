// Đồng bộ danh bạ (bạn bè + nhóm) từ Zalo về SQLite — Phase A (file 17).
// Chạy tay:  node sync-directory.mjs
// Chạy cron: zalo-directory-sync-daily 06:10 hằng ngày.
// Chỉ upsert (không xoá): nếu API trả rỗng thì thử lại 1 lần rồi dừng,
// không bao giờ ghi đè kho bằng danh sách rỗng.
// Token chỉ đọc từ .env của repo, không bao giờ in ra hay ghi vào file.
import { readFileSync } from 'node:fs';
// Thư mục repo sidecar — đặt bằng biến môi trường ZALO_SIDECAR_DIR
// (file zalo-store.js nằm trong repo sidecar, không thuộc repo này).
const REPO = process.env.ZALO_SIDECAR_DIR ?? "";
const { openZaloStore } = await import(`${REPO}/zalo-store.js`);
const BASE = 'http://127.0.0.1:3872';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readToken() {
  const env = readFileSync(`${REPO}/.env`, 'utf8');
  const line = env.split('\n').find((l) => l.startsWith('ZALO_BRIDGE_TOKEN='));
  if (!line) throw new Error('Không thấy ZALO_BRIDGE_TOKEN trong .env');
  return line.slice('ZALO_BRIDGE_TOKEN='.length).trim();
}

async function get(path, token) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} khi gọi ${path}`);
  return res.json();
}

async function getStatus() {
  const res = await fetch(`${BASE}/api/status`, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} khi gọi /api/status`);
  return res.json();
}

const startedAt = Date.now();
const token = readToken();
const status = await getStatus();
const accountId = String(status?.user?.user_id || status?.userId || '');
if (!accountId) throw new Error('Không lấy được user_id từ /api/status');

const store = openZaloStore({ path: `${REPO}/data/zalo.sqlite` });

// Bạn bè: luôn fresh=1 — cache sau khởi động lại có thể rỗng (đo 13:08 09/11:
// gọi không fresh trả 0 bạn, gọi fresh=1 trả đủ 1.354).
let friends = (await get('/control/friends?fresh=1', token)).friends || [];
if (friends.length === 0) {
  await sleep(10_000);
  friends = (await get('/control/friends?fresh=1', token)).friends || [];
}
if (friends.length === 0) throw new Error('API bạn bè trả rỗng 2 lần — dừng, không ghi gì');
let usersUpserted = 0;
for (const f of friends) {
  if (!f?.uid) continue;
  store.upsertUser(accountId, {
    uid: String(f.uid), alias: f.name || '', displayName: f.zaloName || '',
    isFriend: true,
  });
  usersUpserted += 1;
}

let groups = (await get('/control/groups', token)).groups || [];
if (groups.length === 0) {
  await sleep(10_000);
  groups = (await get('/control/groups', token)).groups || [];
}
if (groups.length === 0) throw new Error('API nhóm trả rỗng 2 lần — dừng, không ghi gì');
let groupsUpserted = 0;
for (const g of groups) {
  if (!g?.id) continue;
  store.upsertGroup(accountId, {
    groupId: String(g.id), name: g.name || '',
    // Số thành viên API trả KHÔNG đáng tin (thường là 1000) — chỉ lưu để tham khảo.
    memberCount: Number.isFinite(Number(g.members)) ? Number(g.members) : null,
  });
  groupsUpserted += 1;
}

const counts = store.getDirectoryCounts(accountId);
store.close();
console.log(JSON.stringify({
  accountId, usersUpserted, groupsUpserted,
  usersTotal: counts.users, groupsTotal: counts.groups, eventsTotal: counts.events,
  ms: Date.now() - startedAt,
}));
