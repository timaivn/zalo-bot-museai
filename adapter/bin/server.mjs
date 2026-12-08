#!/usr/bin/env node
/**
 * MCP server (stdio) bọc cầu WebSocket của sidecar Zalo 2anh.
 *
 * v1.9 (08/12/2026): 80 cong cu — v1.8 (79) + 1 gui file/anh bat ky
 * (`zalo_send_file`, bin/send-file.mjs) + cong tac `send_file` (mac dinh
 * TAT, fail-closed) trong bang settings SQLite — cong tac chan ca 4 tool
 * gui file (zalo_send_file, zalo_media, zalo_make_file, zalo_pdf).
 * v1.8 (08/12/2026, dot B): 79 cong cu — v1.7 (54) + 25 tool moi: 24
 * quan ly nhom / poll / ghi chu / gui / ho so / ket ban / lich su live
 * (bin/group-tools.mjs) + 1 thu hoi tin (zalo_recall_message, qua Control
 * API POST /recall). 14 ham dangerous trong dot nay bat buoc
 * `confirmed=true` (theo zalo-policy.js cua cau noi).
 * v1.7 (11/11/2026, đợt 3): 54 công cụ — v1.6 (46) + 8 tool mới: P3.4
 * `zalo_search_kb`; P3.9 `zalo_get_settings`/`zalo_set_settings`; P3.3
 * `zalo_create_pending_reply`/`zalo_list_pending_replies`/
 * `zalo_claim_pending_reply`/`zalo_decide_pending_reply`/
 * `zalo_expire_pending_replies`. P3.2: luật cứng đọc lịch sử trước mọi
 * lệnh gửi (bảng context_reads, tối đa 2 giờ).
 * (thêm `zalo_reply_context`, `zalo_check_draft_repetition`,
 * `zalo_get_waiting_threads`, `zalo_get_response_stats`,
 * `zalo_render_quick_message`, `zalo_get_thread_memory`,
 * `zalo_update_thread_memory`; đọc kho SQLite trực tiếp qua bin/store.mjs)
 * + 1 gửi chữ (`zalo_send_text`, thêm quote chuẩn hoá + mention theo UID,
 * P2.1) + 1 gửi thoại (`zalo_send_voice`, mở 11/11) + 1 gửi lời mời kết bạn
 * (`zalo_send_friend_request`, mở 11/11) + 11 tương tác/nhắc việc/poll
 * (P2.2/P2.3, trong bin/interactions.mjs) + 3 tạo file/gửi media
 * (`zalo_make_file`, `zalo_pdf` — cần python-pptx/pymupdf/pdf2docx, đã cài
 * 11/11; `zalo_media` gửi file ảnh/video đã có sẵn trong ~/workspace, adapter
 * không tự vẽ/tạo ảnh/video AI) + 7 tra cứu công khai. Không còn tool nào
 * đang tắt. Lớp client.py chặn thêm một lần nữa bằng allowlist trước khi
 * nối tới server.
 *
 * Lớp chặn gửi (P1, file 13 §A12) nằm ở `bin/guard.mjs`: chỉ chủ nhân
 * được gửi, nhóm chỉ nhóm trong danh sách cho phép (mặc định chỉ nhóm
 * Tesst), nhịp 5 burst → 20 tin/phút + chống nhắn dồn 6 tin/15s → im
 * 90s. Lớp chặn chạy TRƯỚC mọi lệnh gửi, kể cả khi công cụ gửi được
 * mở trong tương lai.
 *
 * Đường nối:
 *   MCP host (stdio, JSON-RPC 2.0, mỗi dòng một message)
 *     -> server này
 *     -> WebSocket ws://127.0.0.1:3873/?token=... (cầu hermes-bridge.js)
 *     -> sidecar Zalo (server.js) -> zca-js -> Zalo
 *   Riêng trạng thái/sức khoẻ đọc qua HTTP công khai của sidecar:
 *     GET http://127.0.0.1:3872/api/status và /api/health (không cần token,
 *     vì cầu nối không có lệnh trạng thái).
 *
 * Token cầu nối + UID chủ nhân đọc từ .env của repo LÚC CHẠY, không bao
 * giờ ghi/in ra file, log hay kết quả trả về. Repo mặc định:
 * ~/workspace/tools/repos/2anh-zalo-bot (đổi bằng ZALO_SIDECAR_DIR).
 *
 * Cầu nối không giới hạn số client (clients là một Set trong
 * hermes-bridge.js), nhưng client không gửi `ping` sẽ bị đóng vì
 * heartbeat cũ (staleCheckIntervalMs 15s) — server này ping mỗi 10s.
 * Nối vào cầu làm isHermesAttached() thành true: bot nội bộ của sidecar
 * nhường quyền trả lời cho client cầu nối, đúng như thiết kế (adapter là
 * "bộ não" thay Hermes).
 */

import { readFileSync } from 'node:fs';
import { join, dirname, basename, resolve, extname, sep } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { mkdtemp, rm, writeFile, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';
import WebSocket from 'ws';
import { createSendGuard } from './guard.mjs';
import { sanitizeText } from './sanitize.mjs';
import { INTERACTION_TOOLS, handleInteraction, buildQuote, resolveMention } from './interactions.mjs';
import { GROUP_TOOLS, handleGroupTools } from './group-tools.mjs';
import { KB_TOOLS, handleKb } from './kb.mjs';
import { SETTINGS_TOOLS, handleSettings } from './settings.mjs';
import { SEND_FILE_TOOLS, handleSendFile, assertSendFileEnabled } from './send-file.mjs';
import { PENDING_TOOLS, handlePending } from './pending.mjs';
import { recordContextRead, recordContextReadFromRows, getLatestInboundMs, assertContextRead } from './context-guard.mjs';
import { queryStore, execStore, sqlStr, sqlNum, validThreadId, validThreadType } from './store.mjs';
import {
  lookupWebSearch, lookupWebRead, lookupAcademic, lookupWeather,
  lookupExchangeRate, lookupDictionary, lookupSpecies,
} from './lookup.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

const SIDECAR_DIR = process.env.ZALO_SIDECAR_DIR
  || join(homedir(), 'workspace', 'tools', 'repos', '2anh-zalo-bot');

function readEnvFile(path) {
  const out = {};
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new Error(`khong doc duoc .env cua sidecar: ${path}`);
  }
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"'))
      || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

const env = readEnvFile(join(SIDECAR_DIR, '.env'));
const BRIDGE_TOKEN = env.ZALO_BRIDGE_TOKEN || '';
const OWNER_UID = String(env.ZALO_ALLOWED_USERS || '').split(',').map((s) => s.trim()).filter(Boolean)[0] || '';
const BRIDGE_PORT = Number(env.ZALO_BRIDGE_PORT) || 3873;
const ZCA_PORT = Number(env.ZCA_PORT) || 3872;

if (!BRIDGE_TOKEN) {
  console.error('error: thieu ZALO_BRIDGE_TOKEN trong .env cua sidecar');
  process.exit(1);
}
if (!OWNER_UID) {
  console.error('error: thieu ZALO_ALLOWED_USERS trong .env cua sidecar (can UID chu nhan de xin quyen doc)');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Lớp chặn gửi (P1, file 13 §A12) — xem bin/guard.mjs.
// Nhóm cho phép gửi: mặc định chỉ nhóm Tesst; đổi bằng
// ZALO_SEND_GROUP_ALLOWLIST (dạng "id1,id2"). DM: bot = tài khoản cá
// nhân của chính chủ nhân nên mọi DM đều là hội thoại riêng CỦA CHỦ —
// qua kiểm tra thread, nhưng vẫn qua nhịp + chống nhắn dồn, và mọi tin
// gửi thật vẫn cần duyệt đúng nội dung trước. Siết thêm DM bằng
// ZALO_SEND_DM_ALLOWLIST (dạng "id1,id2"): khi đặt thì chỉ DM trong
// danh sách mới được gửi.
// ---------------------------------------------------------------------------
const TESST_GROUP_ID = '6387627562054942050';
const SEND_GROUP_ALLOWLIST = new Set(
  String(env.ZALO_SEND_GROUP_ALLOWLIST || TESST_GROUP_ID)
    .split(',').map((s) => s.trim()).filter(Boolean),
);
const SEND_DM_ALLOWLIST = env.ZALO_SEND_DM_ALLOWLIST
  ? new Set(String(env.ZALO_SEND_DM_ALLOWLIST).split(',').map((s) => s.trim()).filter(Boolean))
  : null;
const sendGuard = createSendGuard({
  ownerUid: OWNER_UID,
  groupAllowlist: SEND_GROUP_ALLOWLIST,
  dmAllowlist: SEND_DM_ALLOWLIST,
  rateBurst: Number(env.ZALO_RATE_BURST) || 5,
  rateIntervalMs: Number(env.ZALO_RATE_INTERVAL_MS) || 3000,
  floodThreshold: Number(env.ZALO_FLOOD_THRESHOLD) || 6,
  floodWindowMs: (Number(env.ZALO_FLOOD_WINDOW_S) || 15) * 1000,
  floodMuteMs: (Number(env.ZALO_FLOOD_MUTE_S) || 90) * 1000,
});

// ---------------------------------------------------------------------------
// Cầu nối WebSocket
// ---------------------------------------------------------------------------

const BRIDGE_CALL_TIMEOUT_MS = 60_000;
const HELLO_TIMEOUT_MS = 10_000;

let ws = null;
let helloReceived = false;
let helloWaiters = [];
let pending = new Map(); // reqId -> { resolve, reject, timer }
let reqSeq = 0;
let pingTimer = null;
let messagesSeen = 0;

function bridgeSend(obj) {
  if (!ws || ws.readyState !== 1) throw new Error('cau noi WebSocket chua mo');
  ws.send(JSON.stringify(obj));
}

function bridgeCall(type, fields = {}, { timeoutMs = BRIDGE_CALL_TIMEOUT_MS, confirmed = false } = {}) {
  const reqId = `mcp-${++reqSeq}`;
  const threadId = fields.threadId != null ? String(fields.threadId) : null;
  const threadType = fields.threadType != null ? Number(fields.threadType) : null;
  const cmd = {
    type,
    reqId,
    // Khối phân quyền của cầu nối (zalo-policy.js): lệnh đọc cần actorUid
    // là chủ nhân + actorRole 'owner'. sourceThreadId/Type là hội thoại
    // đang thao tác; lệnh không gắn hội thoại dùng UID chủ nhân, type 0.
    // confirmed: true chi khi caller truyen ro — cau noi yeu cau xac nhan
    // ro rang cho thao tac nguy hiem (dangerous: ghim, tat tieng...).
    auth: {
      actorUid: OWNER_UID,
      actorRole: 'owner',
      sourceThreadId: threadId || OWNER_UID,
      sourceThreadType: threadType == null ? 0 : threadType,
      ...(confirmed ? { confirmed: true } : {}),
    },
    ...fields,
  };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(reqId);
      reject(new Error(`cau noi khong tra loi lenh ${type} trong ${timeoutMs / 1000}s`));
    }, timeoutMs);
    pending.set(reqId, { resolve, reject, timer });
    try {
      bridgeSend(cmd);
    } catch (err) {
      clearTimeout(timer);
      pending.delete(reqId);
      reject(err);
    }
  });
}

function onBridgeFrame(raw) {
  let msg;
  try {
    msg = JSON.parse(raw.toString());
  } catch {
    return;
  }
  if (msg?.type === 'hello') {
    helloReceived = true;
    for (const resolve of helloWaiters) resolve();
    helloWaiters = [];
    return;
  }
  if (msg?.type === 'message') {
    // Tin Zalo mới về: v0 chỉ đếm, chưa đưa vào công cụ nào (Phase 5).
    messagesSeen += 1;
    return;
  }
  if (msg?.type === 'pong') return;
  if (msg?.type === 'ack' && msg?.reqId && pending.has(msg.reqId)) {
    const { resolve, reject, timer } = pending.get(msg.reqId);
    pending.delete(msg.reqId);
    clearTimeout(timer);
    if (msg.ok) resolve(msg.result ?? null);
    else reject(new Error(msg.error || msg.errorCode || 'cau noi tu choi lenh'));
  }
}

function connectBridge() {
  return new Promise((resolve, reject) => {
    const url = `ws://127.0.0.1:${BRIDGE_PORT}/?token=${encodeURIComponent(BRIDGE_TOKEN)}`;
    const socket = new WebSocket(url, { handshakeTimeout: 10_000 });
    const helloTimer = setTimeout(() => {
      if (!helloReceived) reject(new Error('cau noi khong gui hello trong 10s'));
    }, HELLO_TIMEOUT_MS);
    socket.on('open', () => {
      ws = socket;
      pingTimer = setInterval(() => {
        try { bridgeSend({ type: 'ping' }); } catch { /* se bao loi o lenh sau */ }
      }, 10_000);
      pingTimer.unref?.();
    });
    socket.on('message', onBridgeFrame);
    socket.on('error', (err) => {
      if (!helloReceived) {
        clearTimeout(helloTimer);
        reject(new Error(`khong noi duoc cau WebSocket 3873: ${err?.message || err}`));
      }
    });
    socket.on('close', () => {
      clearTimeout(helloTimer);
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = null;
      ws = null;
      for (const { reject: rej, timer } of pending.values()) {
        clearTimeout(timer);
        rej(new Error('cau noi WebSocket da dong giua chung'));
      }
      pending.clear();
      if (!helloReceived) reject(new Error('cau noi WebSocket dong truoc khi gui hello'));
    });
    helloWaiters.push(() => {
      clearTimeout(helloTimer);
      resolve();
    });
  });
}

// Chuẩn hoá tên để tìm không phân biệt dấu/hoa-thường: bỏ dấu (NFD),
// đ/Đ thành d/D, thường hoá, gộp khoảng trắng. Dùng cho tìm bạn theo tên
// (khớp cả alias lẫn tên hiển thị).
function normalizeName(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------------------------------------------------------------------------
// Hàm thuần cho các tool đọc mới đợt 1+2 (P1.1/P1.4/P1.6/P1.7/P2.4/P2.5).
// Không I/O, không gọi Zalo — chỉ biến đổi dữ liệu đã đọc từ kho.
// ---------------------------------------------------------------------------

// Nhãn ngắn cho tin media (theo conversationContext của source review:
// media JSON → nhãn, không đưa JSON thô vào prompt).
const MEDIA_LABELS = {
  'chat.photo': '[hình ảnh]',
  'chat.video.msg': '[video]',
  'chat.voice': '[voice]',
  'share.file': '[file]',
  'chat.sticker': '[sticker]',
  'chat.location.new': '[vị trí]',
  'chat.recommended': '[cuộc gọi]',
};

function mediaLabel(msgType) {
  return MEDIA_LABELS[String(msgType || '')] || null;
}

// Tách token tiếng Việt đã chuẩn hoá (bỏ dấu, thường hoá) để so tương đồng.
function tokenizeVn(s) {
  return normalizeName(s).split(/[^a-z0-9]+/).filter(Boolean);
}

// Jaccard trên tập token: 1 = giống hệt, 0 = khác hẳn.
function jaccardTokens(aTokens, bTokens) {
  const a = new Set(aTokens);
  const b = new Set(bTokens);
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  return inter / (a.size + b.size - inter);
}

function relTimeVi(ms, nowMs) {
  const diff = Math.max(0, nowMs - ms);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'vừa xong';
  if (min < 60) return `${min} phút trước`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} giờ trước`;
  const d = Math.floor(h / 24);
  return `${d} ngày trước`;
}

function trunc(s, n) {
  const t = String(s || '');
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

// --- P2.5: trích tín hiệu rule-based từ tin gần nhất (theo aiThreadMemory
// của source review — extractSignals, không cần LLM). Hint "nghiêm": bỏ
// 'sao'/'ạ'/'không' vì khớp gần như mọi câu.
const PENDING_HINTS = ['chưa', 'bao giờ', 'khi nào', 'được không', 'thế nào', 'giúp', 'nhờ', 'gửi cho', 'cho mình', 'xin', 'hỏi', '?'];
const RESOLVED_HINTS = ['đã gửi', 'xong', 'cảm ơn', 'cam on', 'đã nhận', 'rồi nhé', 'ok rồi', 'oke rồi'];
const GOAL_HINTS = ['mua', 'chốt', 'báo giá', 'tư vấn', 'đặt hàng', 'đặt cọc', 'hẹn gặp', 'gặp nhau'];
const TASK_HINTS = ['gọi lại', 'nhắc', 'hẹn', 'gửi lại', 'kiểm tra', 'xem lại', 'làm giúp', 'nhớ'];
const STYLE_WORDS = ['em', 'mình', 'shop', 'anh', 'chị', 'tôi', 'tớ'];

function hintHit(normalizedText, hints) {
  return hints.some((h) => normalizedText.includes(h));
}

function mostCommonStyle(texts) {
  const counts = new Map();
  for (const t of texts) {
    const norm = ` ${normalizeName(t)} `;
    for (const w of STYLE_WORDS) {
      if (norm.includes(` ${w} `)) counts.set(w, (counts.get(w) || 0) + 1);
    }
  }
  let best = null;
  let bestN = 0;
  for (const [w, n] of counts) if (n > bestN) { best = w; bestN = n; }
  return best;
}

function extractSignals(messages) {
  const pending = [];
  const resolved = [];
  const goals = [];
  const tasks = [];
  const participants = [];
  const seenParticipants = new Set();
  const selfTexts = [];
  const otherTexts = [];
  for (const m of messages) {
    const text = String(m?.text || '');
    if (!text) continue;
    const norm = normalizeName(text);
    const disp = String(m?.senderDisplay || m?.sender_name || '').trim();
    if (disp && !seenParticipants.has(disp)) {
      seenParticipants.add(disp);
      participants.push(disp);
    }
    const item = trunc(text.replace(/\s+/g, ' '), 180);
    if (m?.is_self) selfTexts.push(text);
    else otherTexts.push(text);
    if (hintHit(norm, PENDING_HINTS) && !m?.is_self && pending.length < 8 && !pending.includes(item)) pending.push(item);
    if (hintHit(norm, RESOLVED_HINTS) && resolved.length < 8 && !resolved.includes(item)) resolved.push(item);
    if (hintHit(norm, GOAL_HINTS) && goals.length < 8 && !goals.includes(item)) goals.push(item);
    if (hintHit(norm, TASK_HINTS) && tasks.length < 8 && !tasks.includes(item)) tasks.push(item);
  }
  const lastInbound = [...messages].reverse().find((m) => !m?.is_self && String(m?.text || '').trim());
  const summary = trunc(
    pending[0] || goals[0] || (lastInbound ? String(lastInbound.text).replace(/\s+/g, ' ') : ''),
    400,
  );
  const selfStyle = mostCommonStyle(selfTexts);
  const otherStyle = mostCommonStyle(otherTexts);
  return {
    summary,
    pending,
    resolved,
    goals,
    tasks,
    participants: participants.slice(0, 8),
    preferences: { self: selfStyle, other: otherStyle },
  };
}

function mergeMemoryLists(oldList, freshList, cap = 8) {
  const out = [...(Array.isArray(oldList) ? oldList : [])];
  for (const item of Array.isArray(freshList) ? freshList : []) {
    if (!out.includes(item)) out.push(item);
  }
  return out.slice(0, cap);
}

// Khối trạng thái hội thoại chèn vào prompt soạn nháp, cap 1700 ký tự
// (theo ThreadMemoryService.buildMemoryBlock của source review).
function buildMemoryBlock(mem) {
  const lines = ['[TRẠNG THÁI HỘI THOẠI]'];
  if (mem?.summary) lines.push(`Tóm tắt: ${mem.summary}`);
  if (mem?.pending?.length) lines.push(`Việc đang mở: ${mem.pending.join(' | ')}`);
  if (mem?.resolved?.length) lines.push(`Đã xong: ${mem.resolved.join(' | ')}`);
  if (mem?.goals?.length) lines.push(`Mục tiêu: ${mem.goals.join(' | ')}`);
  if (mem?.tasks?.length) lines.push(`Việc cần làm: ${mem.tasks.join(' | ')}`);
  if (mem?.participants?.length) lines.push(`Người tham gia: ${mem.participants.join(', ')}`);
  const pref = mem?.preferences || {};
  const style = [pref.self ? `mình xưng "${pref.self}"` : null, pref.other ? `gọi khách "${pref.other}"` : null].filter(Boolean).join(', ');
  if (style) lines.push(`Xưng hô: ${style}`);
  return trunc(lines.join('\n'), 1700);
}

function parseJsonList(s) {
  try {
    const v = JSON.parse(String(s || ''));
    return Array.isArray(v) ? v.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

function parseJsonObj(s) {
  try {
    const v = JSON.parse(String(s || ''));
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------
// Công cụ đọc (v1) — 14 công cụ; công cụ gửi viết sẵn nhưng đang tắt (xem
// SEND_TOOLS_DISABLED bên trên).
// ---------------------------------------------------------------------------

async function httpJson(path) {
  const res = await fetch(`http://127.0.0.1:${ZCA_PORT}${path}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`HTTP ${path} tra ${res.status}`);
  return res.json();
}

// Control API (/control/*) can Bearer token — chi goi phia may chu, token
// khong bao gio roi tien trinh nay.
async function httpControlJson(path) {
  const res = await fetch(`http://127.0.0.1:${ZCA_PORT}${path}`, {
    headers: { Authorization: `Bearer ${BRIDGE_TOKEN}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${path} tra ${res.status}`);
  return res.json();
}

// POST len Control API (vd. /recall) — giong httpControlJson nhung co body JSON.
async function httpControlPost(path, body) {
  const res = await fetch(`http://127.0.0.1:${ZCA_PORT}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${BRIDGE_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    let detail = '';
    try {
      const j = await res.json();
      detail = j?.error ? `: ${j.error}` : '';
    } catch { /* giu nguyen thong bao HTTP */ }
    throw new Error(`HTTP ${path} tra ${res.status}${detail}`);
  }
  return res.json();
}

const TOOLS = [
  {
    name: 'zalo_get_status',
    description: 'Đọc trạng thái thật của sidecar Zalo: đăng nhập chưa, sức khoẻ, listener, cầu nối, kho tin. Chỉ đọc.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'zalo_get_account_info',
    description: 'Đọc hồ sơ tài khoản Zalo đang làm bot (tên hiển thị, UID). Chỉ đọc.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'zalo_list_groups',
    description: 'Liệt kê nhóm Zalo mà tài khoản bot đang ở (id, tên, số thành viên). Có thể tìm theo tên và giới hạn số lượng. Chỉ đọc. Lưu ý: lệnh cầu nối getAllGroups chỉ trả {version, gridVerMap} chứ không phải danh sách nhóm, nên công cụ này đọc qua HTTP Control API của sidecar (token chỉ phía máy chủ).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Tìm theo tên nhóm (không phân biệt hoa thường), bỏ trống = liệt kê tất cả' },
        limit: { type: 'integer', description: 'Số nhóm tối đa, 1-200, mặc định 50', minimum: 1, maximum: 200 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_history',
    description: 'Đọc lịch sử tin nhắn của một hội thoại từ kho SQLite của sidecar (kèm backfill nếu thiếu). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
        count: { type: 'integer', description: 'Số tin tối đa, 1-100, mặc định 30', minimum: 1, maximum: 100 },
      },
      required: ['threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_group_members',
    description: 'Xem thành viên của một nhóm Zalo (tổng số, trưởng/phó nhóm, tối đa 200 hồ sơ). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm' },
      },
      required: ['threadId'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_find_user',
    description: 'Tìm một người dùng Zalo theo số điện thoại (chỉ chủ nhân, qua cầu nối). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        phone: { type: 'string', description: 'Số điện thoại cần tìm (dạng số, có thể kèm + ở đầu)' },
      },
      required: ['phone'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_find_user_by_username',
    description: 'Tìm một người dùng Zalo theo username (chỉ chủ nhân, qua cầu nối). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        username: { type: 'string', description: 'Username Zalo cần tìm' },
      },
      required: ['username'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_user_info',
    description: 'Xem hồ sơ của một hoặc nhiều người dùng Zalo theo UID (chỉ chủ nhân, qua cầu nối). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string', description: 'UID của một người (dùng userId hoặc userIds)' },
        userIds: { type: 'array', items: { type: 'string' }, description: 'Danh sách UID (tối đa 100)' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_list_friends',
    description: 'Liệt kê bạn bè của tài khoản bot (chỉ chủ nhân, qua cầu nối; cầu nối cắt tối đa 200 mục/lần). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        count: { type: 'integer', description: 'Số bạn tối đa mỗi trang, 1-200, mặc định 50', minimum: 1, maximum: 200 },
        page: { type: 'integer', description: 'Trang, bắt đầu từ 0, mặc định 0', minimum: 0 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_find_user_by_name',
    description: 'Tìm bạn bè Zalo theo tên — khớp cả tên gợi nhớ/alias (trường name, do chủ nhân đặt) và tên hiển thị trên Zalo (trường zaloName), không phân biệt dấu và hoa/thường, khớp một phần tên cũng được. Trả về UID để gửi tin. Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Tên cần tìm (một phần tên cũng được, gõ không dấu cũng khớp)' },
        limit: { type: 'integer', description: 'Số kết quả tối đa, 1-20, mặc định 10', minimum: 1, maximum: 20 },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_group_info',
    description: 'Xem thông tin live của một nhóm Zalo (tên, thành viên, trưởng/phó, cài đặt) qua cầu nối. Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm' },
      },
      required: ['threadId'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_search_stickers',
    description: 'Tìm sticker Zalo theo từ khoá (qua cầu nối). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Từ khoá tìm sticker' },
        limit: { type: 'integer', description: 'Số sticker tối đa, 1-50, mặc định 10', minimum: 1, maximum: 50 },
      },
      required: ['keyword'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_sticker_detail',
    description: 'Xem chi tiết sticker Zalo theo id (qua cầu nối). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        stickerIds: { description: 'Một id sticker (số) hoặc danh sách id (tối đa 100)' },
      },
      required: ['stickerIds'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_history_range',
    description: 'Đọc lịch sử tin nhắn của một hội thoại trong một khoảng thời gian, từ kho SQLite của sidecar (không gọi Zalo live; chỉ chủ nhân). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
        sinceMs: { type: 'integer', description: 'Mốc bắt đầu (epoch ms, mặc định 0 = từ đầu)' },
        untilMs: { type: 'integer', description: 'Mốc kết thúc (epoch ms, mặc định không giới hạn)' },
        cursor: { type: 'string', description: 'Con trỏ phân trang dạng "timestamp_ms:rowid" (lấy từ lần gọi trước)' },
        limit: { type: 'integer', description: 'Số tin tối đa, 1-200, mặc định 50', minimum: 1, maximum: 200 },
      },
      required: ['threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_search_history',
    description: 'Tìm trong lịch sử tin nhắn của một hội thoại (theo nội dung và/hoặc tên người gửi), từ kho SQLite của sidecar (không gọi Zalo live). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
        query: { type: 'string', description: 'Từ/cụm cần tìm trong nội dung tin (không phân biệt dấu)' },
        sender: { type: 'string', description: 'Tên người gửi cần lọc' },
        sinceMs: { type: 'integer', description: 'Chỉ tìm tin từ mốc này (epoch ms, mặc định 0)' },
        limit: { type: 'integer', description: 'Số tin tối đa, 1-40, mặc định 20', minimum: 1, maximum: 40 },
      },
      required: ['threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_send_text',
    description: 'Gửi tin chữ vào một hội thoại Zalo (qua lệnh send của cầu nối: dịch Markdown, chia chunk, gắn tag). ĐÃ MỞ 08:25 09/11 theo duyệt riêng của user; mỗi tin gửi thật vẫn cần duyệt đúng nội dung trước; qua lớp chặn guard.mjs (chỉ chủ nhân, chỉ nhóm trong allowlist).',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
        text: { type: 'string', description: 'Nội dung tin (tối đa 2000 ký tự mỗi tin; cầu nối tự chia chunk nếu dài)' },
        quote: { type: 'object', description: 'Trích dẫn tin gốc (tùy chọn, theo định dạng quote của cầu nối)' },
        mention: { type: 'object', description: 'Tag 1 người (P2.1): {uid, name} với UID đã tra bằng zalo_find_user_by_name, hoặc {name, matches} — tên trùng thì gửi không tag + cảnh báo; không đoán UID từ tên' },
      },
      required: ['threadId', 'threadType', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_web_search',
    description: 'Tìm kiếm web công khai (DuckDuckGo lite, không khoá). Chỉ đọc. Bản gốc dùng Hermes core web_search — ở đây gọi thẳng DuckDuckGo lite.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Từ khoá tìm kiếm' },
        limit: { type: 'integer', description: 'Số kết quả tối đa, 1-10, mặc định 5', minimum: 1, maximum: 10 },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_web_read',
    description: 'Đọc nội dung văn bản của tối đa 5 trang web công khai (chỉ http/https công cộng, chặn localhost/IP nội bộ). Chỉ đọc. Tài liệu Google tự đổi sang đường /export.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Một URL công khai' },
        urls: { type: 'array', items: { type: 'string' }, description: 'Danh sách URL công khai (tối đa 5)' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_academic_search',
    description: 'Tìm bài báo khoa học, tìm PDF mở, đọc toàn văn PMC, tra tạp chí DOAJ, tạo trích dẫn (PubMed, Crossref, OpenAlex, arXiv, Europe PMC, CORE — công khai, không khoá; khoá CORE/OpenAlex tuỳ chọn qua biến môi trường). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'search (mặc định), cite, find_pdf, fulltext, journal', enum: ['search', 'cite', 'find_pdf', 'fulltext', 'journal'] },
        query: { type: 'string', description: 'Từ khoá (tiếng Anh cho kết quả tốt nhất); journal thì là ISSN hoặc tên tạp chí' },
        doi: { type: 'string', description: 'DOI, dùng cho cite / find_pdf / fulltext' },
        source: { type: 'string', description: 'Nguồn tìm: pubmed (mặc định), crossref, openalex, core, arxiv, europepmc', enum: ['pubmed', 'crossref', 'openalex', 'core', 'arxiv', 'europepmc'] },
        limit: { type: 'integer', description: 'Số kết quả tối đa, 1-10, mặc định 5', minimum: 1, maximum: 10 },
        abstracts: { type: 'boolean', description: 'Kèm tóm tắt hay không (mặc định true)' },
        style: { type: 'string', description: 'Kiểu trích dẫn cho cite: apa, ieee, vancouver, harvard, chicago, mla' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_weather',
    description: 'Thời tiết hiện tại và dự báo của một địa danh (Open-Meteo, không khoá; giờ Việt Nam). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        place: { type: 'string', description: "Tên địa điểm, vd. 'Hà Nội' hoặc 'Đà Lạt'" },
        days: { type: 'integer', description: 'Số ngày dự báo, 1-7, mặc định 3', minimum: 1, maximum: 7 },
      },
      required: ['place'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_exchange_rate',
    description: 'Quy đổi tiền tệ (Frankfurter, Currency-api; không khoá). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        base: { type: 'string', description: 'Mã tiền gốc, 3 chữ cái, vd. USD' },
        target: { type: 'string', description: 'Mã tiền đích, 3 chữ cái, vd. VND' },
        amount: { type: 'number', description: 'Số tiền, mặc định 1' },
      },
      required: ['base', 'target'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_dictionary',
    description: 'Tra từ điển (Free Dictionary cho tiếng Anh, Wiktionary cho thứ tiếng khác; không khoá). Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        word: { type: 'string', description: 'Từ hoặc cụm từ ngắn (≤ 60 ký tự)' },
        lang: { type: 'string', description: 'Mã ngôn ngữ, mặc định en (vd. en, vi, fr, de)' },
      },
      required: ['word'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_species',
    description: 'Tra loài sinh vật theo tên khoa học hoặc tên tiếng Anh (iNaturalist + GBIF; không khoá). Chỉ đọc. Lưu ý: iNaturalist gần như không hiểu tên tiếng Việt — đổi sang tên khoa học/tiếng Anh trước khi tra.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: "Tên loài, vd. 'lotus' hoặc 'Nelumbo nucifera'" },
      },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_reply_context',
    description: 'Gói bối cảnh hội thoại trước khi trả lời (P1.1, đợt 1): 15 tin gần nhất của thread (thứ tự thời gian), tên hiển thị + alias người gửi mỗi tin, tên nhóm nếu là nhóm, danh sách tin đến chưa trả lời, media thành nhãn [hình ảnh]/[video]/[voice]/[file], quote ≤120 ký tự. Chỉ đọc từ kho SQLite; KHÔNG trả SĐT. Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
        limit: { type: 'integer', description: 'Số tin tối đa, 1-30, mặc định 15', minimum: 1, maximum: 30 },
      },
      required: ['threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_check_draft_repetition',
    description: 'Chống lặp nháp (P1.4, đợt 1): so nháp mới với 12 tin đã gửi gần nhất trong thread bằng Jaccard trên token đã chuẩn hoá (bỏ dấu, thường hoá); trả điểm tương đồng cao nhất + tin giống nhất; ngưỡng cảnh báo 0.6. Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
        draftText: { type: 'string', description: 'Nội dung nháp cần kiểm tra' },
      },
      required: ['threadId', 'threadType', 'draftText'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_waiting_threads',
    description: 'Thread đang chờ trả lời (P1.6, đợt 1): các thread có tin đến chưa được trả lời + thời gian chờ + mức P0 chờ >24h / P1 2–24h / P2 <2h; im lặng >72h ghi chú riêng. Chỉ đọc từ kho SQLite.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', description: 'Số thread tối đa, 1-200, mặc định 100', minimum: 1, maximum: 200 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_response_stats',
    description: 'Đo tốc độ + tỷ lệ trả lời (P1.7, đợt 1): median/p90 thời gian trả lời, % trả lời trong 5/60 phút, tỷ lệ trả lời 7 ngày qua; tách tin chủ gửi (is_self=1) với tin đến. Chỉ đọc từ kho SQLite.',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Số ngày nhìn lại, 1-30, mặc định 7', minimum: 1, maximum: 30 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_render_quick_message',
    description: 'Tin nhanh có biến (P2.4, đợt 2): chỉ render, KHÔNG gửi. Thay {ten_khach} = alias trước, tên hiển thị sau (tra bảng users); {ten_nv} = "Tuấn Phong"; {ten_shop} giữ nguyên placeholder + cảnh báo. Trả text đã thay + cảnh báo nếu còn placeholder.',
    inputSchema: {
      type: 'object',
      properties: {
        template: { type: 'string', description: 'Mẫu tin, vd. "Chào {ten_khach}, em là {ten_nv} ạ"' },
        threadId: { type: 'string', description: 'ID người chat (DM) để tra tên khách; bỏ trống nếu không tra' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm; mặc định 0', enum: [0, 1] },
      },
      required: ['template'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_get_thread_memory',
    description: 'Đọc bộ nhớ dài hạn của thread (P2.5, đợt 2): summary, việc đang mở, đã xong, mục tiêu, việc cần làm, người tham gia, xưng hô — từ bảng thread_memory. Chỉ đọc.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
      },
      required: ['threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_update_thread_memory',
    description: 'Cập nhật bộ nhớ thread bằng trích tín hiệu rule-based từ 30 tin gần nhất (P2.5, đợt 2): việc đang mở, xưng hô, mục tiêu; khối trạng thái ≤1700 ký tự; không cần LLM. Chỉ ghi bảng thread_memory, không chạm bảng tin.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
      },
      required: ['threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_send_voice',
    description: 'Gửi tin thoại vào một hội thoại Zalo (qua invoke sendVoice; voiceUrl phải là link http/https CÔNG KHAI tới file .aac — xem V10). ĐÃ MỞ 11/11/2026 (user duyệt mở cả 4 tool còn lại). Mỗi tin gửi thật vẫn cần duyệt đúng nội dung trước; qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
        voiceUrl: { type: 'string', description: 'Link công khai tới file .aac (Zalo tải audio từ link này)' },
        ttl: { type: 'integer', description: 'Thời gian sống (giây), mặc định 0', minimum: 0 },
      },
      required: ['threadId', 'threadType', 'voiceUrl'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_make_file',
    description: 'Dựng tệp Word/PowerPoint/Excel/PDF/Markdown từ nội dung bot soạn rồi gửi vào cuộc trò chuyện (dùng file_maker.py của repo gốc; giới hạn: tiêu đề ≤200 ký tự, nội dung ≤30000 ký tự). ĐÃ MỞ 11/11/2026 (user duyệt mở cả 4 tool còn lại; python-pptx đã cài cùng ngày nên pptx chạy được). Mỗi lần gửi tệp thật vẫn cần duyệt đúng nội dung trước; qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', description: 'docx, pptx, xlsx, pdf, md', enum: ['docx', 'pptx', 'xlsx', 'pdf', 'md'] },
        title: { type: 'string', description: 'Tiêu đề tệp (≤200 ký tự)' },
        filename: { type: 'string', description: 'Tên tệp muốn đặt (tuỳ chọn)' },
        content: { type: 'string', description: 'Nội dung văn bản (docx/pdf/md; ≤30000 ký tự)' },
        slides: { type: 'array', description: 'Danh sách slide cho pptx, mỗi slide có title và bullets' },
        sheets: { type: 'array', description: 'Danh sách sheet cho xlsx, mỗi sheet có name và rows' },
        caption: { type: 'string', description: 'Lời nhắn kèm khi gửi tệp' },
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
      },
      required: ['format', 'threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_pdf',
    description: 'Chuyển PDF sang Word, gộp hoặc tách trang PDF rồi gửi kết quả (dùng pdf_tools.py của repo gốc; chỉ nhận tệp PDF nằm trong ~/workspace). ĐÃ MỞ 11/11/2026 (user duyệt mở cả 4 tool còn lại; pymupdf + pdf2docx đã cài cùng ngày). Mỗi lần gửi tệp thật vẫn cần duyệt đúng nội dung trước; qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'to_word, merge, split', enum: ['to_word', 'merge', 'split'] },
        files: { type: 'array', items: { type: 'string' }, description: 'Danh sách đường dẫn tệp PDF trong ~/workspace' },
        pages: { type: 'string', description: 'Khoảng trang cho split, vd. 1-3, 5' },
        caption: { type: 'string', description: 'Lời nhắn kèm khi gửi tệp' },
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
      },
      required: ['action', 'files', 'threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_media',
    description: 'Gửi ảnh/video ĐÃ CÓ SẴN trong ~/workspace vào một hội thoại Zalo (qua invoke sendMessage kèm attachments). File ảnh/video tạo bằng công cụ media của Muse ở tầng chat rồi gửi qua đây — adapter KHÔNG tự vẽ/tạo ảnh/video AI (bản gốc dùng provider của Hermes, không có ở đây). ĐÃ MỞ 11/11/2026 (user duyệt mở cả 4 tool còn lại). Mỗi lần gửi thật vẫn cần duyệt đúng tệp + nội dung trước; qua guard.',
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string', description: 'Đường dẫn file ảnh/video trong ~/workspace, vd. ~/workspace/anh.jpg (đuôi: jpg/jpeg/png/gif/webp/bmp/heic/mp4/mov/m4v/avi/mkv/webm)' },
        caption: { type: 'string', description: 'Lời nhắn kèm khi gửi tệp' },
        threadId: { type: 'string', description: 'ID nhóm hoặc ID người chat' },
        threadType: { type: 'integer', description: '0 = nhắn riêng, 1 = nhóm', enum: [0, 1] },
      },
      required: ['file', 'threadId', 'threadType'],
      additionalProperties: false,
    },
  },
  {
    name: 'zalo_recall_message',
    description: 'Thu hoi mot tin Zalo DO CHINH TAI KHOAN BOT GUI (qua Control API POST /recall cua sidecar, lenh undo). BAT BUOC confirmed=true; qua guard + luat cung P3.2 (phai doc lich su thread truoc). GIOI HAN: lenh send cua cau noi KHONG tra msgId, nen tool nay KHONG tu lay duoc msgId — bat buoc nguoi dung cung cap ca msgId VA cliMsgId (ca hai la chu so, lay tu tin tho trong lich su, vd. tin tra ve tu zalo_get_history); thieu mot trong hai thi khong thu hoi duoc. Chi thu hoi duoc tin cua chinh bot, khong thu hoi tin nguoi khac; nguoi nhan co the da doc truoc khi thu hoi.',
    inputSchema: {
      type: 'object',
      properties: {
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat chua tin can thu hoi' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
        msgId: { type: 'string', description: 'msgId cua tin can thu hoi (chu so; lenh send khong tra msgId nen phai lay tu lich su tin tho)' },
        cliMsgId: { type: 'string', description: 'cliMsgId cua tin can thu hoi (chu so, cap doi voi msgId)' },
        confirmed: { type: 'boolean', description: 'BAT BUOC true — chi true khi user da duyet ro viec thu hoi tin nay' },
      },
      required: ['threadId', 'threadType', 'msgId', 'cliMsgId', 'confirmed'],
      additionalProperties: false,
    },
  },
  // P2.1/P2.2/P2.3 (đợt 2): 11 tool tương tác + nhắc việc/poll — định nghĩa trong bin/interactions.mjs.
  ...INTERACTION_TOOLS,
  // Dot nang cap phuong an B (08/12/2026): 24 tool quan ly nhom / poll /
  // ghi chu / gui / ho so / ket ban / lich su live — bin/group-tools.mjs.
  ...GROUP_TOOLS,
  // Đợt 3: P3.4 KB tìm từ khóa (bin/kb.mjs), P3.9 cài đặt toggle (bin/settings.mjs),
  // P3.3 hàng chờ duyệt nháp (bin/pending.mjs).
  ...KB_TOOLS,
  ...SETTINGS_TOOLS,
  // 08/12/2026: gui file/anh bat ky + cong tac send_file (bin/send-file.mjs).
  ...SEND_FILE_TOOLS,
  ...PENDING_TOOLS,
];

// P3.2: ghi lần đọc lịch sử sau mỗi lần đọc qua cầu nối (zalo_get_history /
// zalo_get_history_range / zalo_search_history). latestMsgMs lấy max(kho,
// cầu nối) để không báo stale oan khi kho chưa kịp backfill tin cầu nối
// vừa trả. Lỗi ghi kho không làm hỏng tool đọc — chỉ log; lần gửi sau sẽ
// báo context_not_read rõ ràng thay vì lặng lẽ gửi không có lịch sử.
async function recordHistoryRead(threadId, threadType, res) {
  try {
    const rows = Array.isArray(res) ? res : (Array.isArray(res?.messages) ? res.messages : []);
    let latest = await getLatestInboundMs(threadId, threadType);
    for (const r of rows) {
      const t = Number(r?.timestampMs ?? r?.timestamp_ms ?? r?.timestamp ?? r?.time ?? 0);
      if (Number.isFinite(t) && t > latest) latest = t;
    }
    await recordContextRead(threadId, threadType, { msgCount: rows.length, latestMsgMs: latest });
  } catch (err) {
    console.error(`[zalo-sidecar-mcp] khong ghi duoc context_read (${threadId}): ${err?.message || err}`);
  }
}

async function runTool(name, args) {
  switch (name) {
    case 'zalo_get_status': {
      const [status, health] = await Promise.all([
        httpJson('/api/status'),
        httpJson('/api/health'),
      ]);
      return { status, health };
    }
    case 'zalo_get_account_info':
      return bridgeCall('invoke', { method: 'fetchAccountInfo', args: [] });
    case 'zalo_list_groups': {
      const data = await httpControlJson('/control/groups');
      const all = Array.isArray(data?.groups) ? data.groups : [];
      const query = String(args?.query || '').trim().toLowerCase();
      const limit = Math.min(Math.max(Number(args?.limit) || 50, 1), 200);
      const matched = query
        ? all.filter((g) => String(g?.name || '').toLowerCase().includes(query))
        : all;
      return {
        total: all.length,
        matched: matched.length,
        groups: matched.slice(0, limit),
        truncated: matched.length > limit,
      };
    }
    case 'zalo_get_history': {
      const threadId = String(args?.threadId || '');
      const threadType = Number(args?.threadType);
      if (!threadId) throw new Error('thieu threadId');
      if (threadType !== 0 && threadType !== 1) throw new Error('threadType phai la 0 (rieng) hoac 1 (nhom)');
      const count = Math.min(Math.max(Number(args?.count) || 30, 1), 100);
      const res = await bridgeCall('history', { threadId, threadType, count });
      await recordHistoryRead(threadId, threadType, res); // P3.2
      return res;
    }
    case 'zalo_get_group_members': {
      const threadId = String(args?.threadId || '');
      if (!threadId) throw new Error('thieu threadId');
      return bridgeCall('group_members', { threadId, threadType: 1 });
    }
    case 'zalo_find_user': {
      const phone = String(args?.phone || '').trim();
      if (!/^\+?\d{5,15}$/.test(phone)) throw new Error('so dien thoai khong hop le (chi so, 5-15 chu so, duoc phep + o dau)');
      return bridgeCall('invoke', { method: 'findUser', args: [phone] });
    }
    case 'zalo_find_user_by_username': {
      const username = String(args?.username || '').trim();
      if (!username) throw new Error('thieu username');
      return bridgeCall('invoke', { method: 'findUserByUsername', args: [username] });
    }
    case 'zalo_get_user_info': {
      let ids = [];
      if (Array.isArray(args?.userIds)) ids = args.userIds.map((v) => String(v)).filter(Boolean);
      else if (args?.userId) ids = [String(args.userId)];
      if (!ids.length) throw new Error('thieu userId (hoac userIds)');
      if (ids.length > 100) throw new Error('toi da 100 UID moi lan goi');
      return bridgeCall('invoke', { method: 'getUserInfo', args: [ids.length === 1 ? ids[0] : ids] });
    }
    case 'zalo_list_friends': {
      const count = Math.min(Math.max(Number(args?.count) || 50, 1), 200);
      const page = Math.max(Number(args?.page) || 0, 0);
      return bridgeCall('invoke', { method: 'getAllFriends', args: [count, page] });
    }
    case 'zalo_find_user_by_name': {
      const query = String(args?.query || '').trim();
      if (!query) throw new Error('thieu query (ten can tim)');
      const limit = Math.min(Math.max(Number(args?.limit) || 10, 1), 20);
      // Đọc qua HTTP Control API (1 lần trả đủ 1.354 bạn) như zalo_list_groups
      // đã làm — cầu nối getAllFriends cắt 200 mục/trang, phải lật nhiều trang.
      const data = await httpControlJson('/control/friends');
      const friends = Array.isArray(data?.friends) ? data.friends : [];
      const q = normalizeName(query);
      const all = [];
      for (const f of friends) {
        const alias = String(f?.name || '');
        const display = String(f?.zaloName || '');
        const aliasHit = normalizeName(alias).includes(q);
        const displayHit = normalizeName(display).includes(q);
        if (!aliasHit && !displayHit) continue;
        all.push({
          uid: String(f?.uid || ''),
          name: alias,
          zaloName: display,
          matched: aliasHit && displayHit ? 'both' : (aliasHit ? 'alias' : 'display'),
        });
      }
      return { query, totalFriends: friends.length, matchedTotal: all.length, count: Math.min(all.length, limit), matches: all.slice(0, limit) };
    }
    case 'zalo_get_group_info': {
      const threadId = String(args?.threadId || '');
      if (!threadId) throw new Error('thieu threadId');
      return bridgeCall('invoke', { method: 'getGroupInfo', args: [threadId] });
    }
    case 'zalo_search_stickers': {
      const keyword = String(args?.keyword || '').trim();
      if (!keyword) throw new Error('thieu keyword');
      const limit = Math.min(Math.max(Number(args?.limit) || 10, 1), 50);
      return bridgeCall('invoke', { method: 'searchSticker', args: [keyword, limit] });
    }
    case 'zalo_get_sticker_detail': {
      const raw = args?.stickerIds;
      let ids = [];
      if (typeof raw === 'number') ids = [raw];
      else if (Array.isArray(raw)) ids = raw.map((v) => Number(v)).filter((v) => Number.isFinite(v));
      if (!ids.length) throw new Error('thieu stickerIds (so hoac danh sach so)');
      if (ids.length > 100) throw new Error('toi da 100 id moi lan goi');
      return bridgeCall('invoke', { method: 'getStickersDetail', args: [ids.length === 1 ? ids[0] : ids] });
    }
    case 'zalo_get_history_range': {
      const threadId = String(args?.threadId || '');
      const threadType = Number(args?.threadType);
      if (!threadId) throw new Error('thieu threadId');
      if (threadType !== 0 && threadType !== 1) throw new Error('threadType phai la 0 (rieng) hoac 1 (nhom)');
      const fields = { threadId, threadType };
      if (args?.sinceMs != null) fields.sinceMs = Number(args.sinceMs);
      if (args?.untilMs != null) fields.untilMs = Number(args.untilMs);
      if (args?.cursor) fields.cursor = String(args.cursor);
      fields.limit = Math.min(Math.max(Number(args?.limit) || 50, 1), 200);
      const res = await bridgeCall('history_range', fields);
      await recordHistoryRead(threadId, threadType, res); // P3.2
      return res;
    }
    case 'zalo_search_history': {
      const threadId = String(args?.threadId || '');
      const threadType = Number(args?.threadType);
      if (!threadId) throw new Error('thieu threadId');
      if (threadType !== 0 && threadType !== 1) throw new Error('threadType phai la 0 (rieng) hoac 1 (nhom)');
      const query = String(args?.query || '').trim();
      const sender = String(args?.sender || '').trim();
      if (!query && !sender) throw new Error('can query (noi dung) hoac sender (ten nguoi gui) de tim');
      const fields = { threadId, threadType, query, sender };
      if (args?.sinceMs != null) fields.sinceMs = Number(args.sinceMs);
      fields.limit = Math.min(Math.max(Number(args?.limit) || 20, 1), 40);
      const res = await bridgeCall('history_search', fields);
      await recordHistoryRead(threadId, threadType, res); // P3.2
      return res;
    }
    case 'zalo_reply_context': {
      const threadId = validThreadId(args?.threadId);
      const threadType = validThreadType(args?.threadType);
      const limit = Math.min(Math.max(Number(args?.limit) || 15, 1), 30);
      const rows = await queryStore(
        `SELECT msg_id, sender_uid, sender_name, text, msg_type, timestamp_ms, is_self, source `
        + `FROM messages WHERE thread_id=${sqlStr(threadId)} AND thread_type=${threadType} `
        + `ORDER BY timestamp_ms DESC LIMIT ${limit}`,
      );
      rows.reverse(); // thứ tự thời gian (cũ → mới)
      const uids = [...new Set(rows.map((r) => String(r.sender_uid || '')).filter(Boolean))];
      const users = uids.length
        ? await queryStore(`SELECT uid, alias, display_name FROM users WHERE uid IN (${uids.map(sqlStr).join(',')})`)
        : [];
      const userByUid = new Map(users.map((u) => [String(u.uid), u]));
      let groupName = null;
      if (threadType === 1) {
        const g = await queryStore(`SELECT name FROM groups WHERE group_id=${sqlStr(threadId)}`);
        groupName = g[0]?.name ? String(g[0].name) : null;
      }
      const lastOut = await queryStore(
        `SELECT MAX(timestamp_ms) AS mx FROM messages WHERE thread_id=${sqlStr(threadId)} AND thread_type=${threadType} AND is_self=1`,
      );
      const lastOutMs = Number(lastOut[0]?.mx) || 0;
      const unrepliedCount = await queryStore(
        `SELECT COUNT(*) AS c FROM messages WHERE thread_id=${sqlStr(threadId)} AND thread_type=${threadType} AND is_self=0 AND timestamp_ms > ${sqlNum(lastOutMs)}`,
      );
      const unrepliedRows = await queryStore(
        `SELECT msg_id, sender_uid, sender_name, text, msg_type, timestamp_ms FROM messages `
        + `WHERE thread_id=${sqlStr(threadId)} AND thread_type=${threadType} AND is_self=0 AND timestamp_ms > ${sqlNum(lastOutMs)} `
        + `ORDER BY timestamp_ms ASC LIMIT 20`,
      );
      const mapMsg = (r) => {
        const u = userByUid.get(String(r.sender_uid || ''));
        const label = mediaLabel(r.msg_type);
        const text = label || String(r.text || '');
        return {
          msgId: r.msg_id ? String(r.msg_id) : null,
          timestampMs: Number(r.timestamp_ms),
          at: new Date(Number(r.timestamp_ms)).toISOString(),
          isSelf: Number(r.is_self) === 1,
          senderUid: String(r.sender_uid || ''),
          senderDisplay: u?.display_name ? String(u.display_name) : String(r.sender_name || ''),
          senderAlias: u?.alias ? String(u.alias) : null,
          msgType: String(r.msg_type || ''),
          text,
          quote: trunc(text.replace(/\s+/g, ' '), 120),
        };
      };
      // P1.2: che PII + escape injection trên mọi text trước khi trả về.
      // Tên người gửi + UID giữ nguyên (cần để xưng hô / định danh).
      const sanitizeCounts = { phone: 0, email: 0, idDoc: 0 };
      const sanitizeMsgs = (list) => list.map((m) => {
        const r = sanitizeText(m.text ?? '');
        sanitizeCounts.phone += r.counts.phone;
        sanitizeCounts.email += r.counts.email;
        sanitizeCounts.idDoc += r.counts.idDoc;
        const cleanText = r.text;
        return { ...m, text: cleanText, quote: trunc(cleanText.replace(/\s+/g, ' '), 120) };
      });
      const messages = sanitizeMsgs(rows.map(mapMsg));
      const unreplied = sanitizeMsgs(unrepliedRows.map(mapMsg));
      const cleanGroupName = typeof groupName === 'string' ? sanitizeText(groupName).text : groupName;
      // P3.2: ghi lần đọc lịch sử (từ chính các dòng kho vừa trả).
      try {
        await recordContextReadFromRows(threadId, threadType, rows);
      } catch (err) {
        console.error(`[zalo-sidecar-mcp] khong ghi duoc context_read (${threadId}): ${err?.message || err}`);
      }
      return {
        threadId,
        threadType,
        groupName: cleanGroupName,
        count: messages.length,
        limit,
        lastOutboundMs: lastOutMs || null,
        unrepliedCount: Number(unrepliedCount[0]?.c) || 0,
        unreplied,
        messages,
        sanitize_counts: sanitizeCounts,
      };
    }
    case 'zalo_check_draft_repetition': {
      const threadId = validThreadId(args?.threadId);
      const threadType = validThreadType(args?.threadType);
      const draftText = String(args?.draftText || '').trim();
      if (!draftText) throw new Error('thieu draftText');
      const sent = await queryStore(
        `SELECT msg_id, text, timestamp_ms FROM messages WHERE thread_id=${sqlStr(threadId)} AND thread_type=${threadType} `
        + `AND is_self=1 AND text <> '' ORDER BY timestamp_ms DESC LIMIT 12`,
      );
      const draftTokens = tokenizeVn(draftText);
      let best = null;
      const scored = sent.map((m) => {
        const score = jaccardTokens(draftTokens, tokenizeVn(String(m.text || '')));
        return { msgId: m.msg_id ? String(m.msg_id) : null, text: String(m.text || ''), timestampMs: Number(m.timestamp_ms), score: Math.round(score * 1000) / 1000 };
      });
      scored.sort((a, b) => b.score - a.score);
      best = scored[0] || null;
      const threshold = 0.6;
      return {
        threadId,
        threadType,
        draftText,
        compared: sent.length,
        threshold,
        maxScore: best ? best.score : 0,
        warn: best ? best.score >= threshold : false,
        mostSimilar: best,
        top: scored.slice(0, 3),
      };
    }
    case 'zalo_get_waiting_threads': {
      const limit = Math.min(Math.max(Number(args?.limit) || 100, 1), 200);
      const nowMs = Date.now();
      const rows = await queryStore(
        `SELECT m.thread_id, m.thread_type, m.sender_uid, m.sender_name, m.text, m.msg_type, m.timestamp_ms `
        + `FROM messages m JOIN (SELECT thread_id, thread_type, MAX(timestamp_ms) AS mx FROM messages GROUP BY thread_id, thread_type) t `
        + `ON m.thread_id=t.thread_id AND m.thread_type=t.thread_type AND m.timestamp_ms=t.mx `
        + `WHERE m.is_self=0 ORDER BY m.timestamp_ms ASC`,
      );
      const seen = new Set();
      const waiting = [];
      for (const r of rows) {
        const key = `${r.thread_id}:${r.thread_type}`;
        if (seen.has(key)) continue;
        seen.add(key);
        waiting.push(r);
      }
      const uids = [...new Set(waiting.map((r) => String(r.sender_uid || '')).filter(Boolean))];
      const users = uids.length
        ? await queryStore(`SELECT uid, alias, display_name FROM users WHERE uid IN (${uids.map(sqlStr).join(',')})`)
        : [];
      const userByUid = new Map(users.map((u) => [String(u.uid), u]));
      const groupIds = [...new Set(waiting.filter((r) => Number(r.thread_type) === 1).map((r) => String(r.thread_id)))];
      const groups = groupIds.length
        ? await queryStore(`SELECT group_id, name FROM groups WHERE group_id IN (${groupIds.map(sqlStr).join(',')})`)
        : [];
      const groupById = new Map(groups.map((g) => [String(g.group_id), String(g.name || '')]));
      const threads = waiting.slice(0, limit).map((r) => {
        const waitingMs = nowMs - Number(r.timestamp_ms);
        const waitingHours = Math.round((waitingMs / 3_600_000) * 10) / 10;
        const priority = waitingHours > 24 ? 'P0' : (waitingHours >= 2 ? 'P1' : 'P2');
        const u = userByUid.get(String(r.sender_uid || ''));
        const label = mediaLabel(r.msg_type);
        const lastText = label || String(r.text || '');
        return {
          threadId: String(r.thread_id),
          threadType: Number(r.thread_type),
          threadName: Number(r.thread_type) === 1
            ? (groupById.get(String(r.thread_id)) || null)
            : (u?.alias ? String(u.alias) : (u?.display_name ? String(u.display_name) : String(r.sender_name || ''))),
          senderDisplay: u?.display_name ? String(u.display_name) : String(r.sender_name || ''),
          senderAlias: u?.alias ? String(u.alias) : null,
          lastMessageAt: new Date(Number(r.timestamp_ms)).toISOString(),
          waitingHours,
          waitingLabel: relTimeVi(Number(r.timestamp_ms), nowMs),
          priority,
          note: waitingHours > 72 ? 'im lặng >72h — cân nhắc liên hệ lại hoặc đóng thread' : null,
          lastMessagePreview: trunc(lastText.replace(/\s+/g, ' '), 120),
        };
      });
      const counts = { P0: 0, P1: 0, P2: 0 };
      for (const t of threads) counts[t.priority] += 1;
      return { now: new Date(nowMs).toISOString(), totalWaiting: waiting.length, returned: threads.length, counts, threads };
    }
    case 'zalo_get_response_stats': {
      const days = Math.min(Math.max(Number(args?.days) || 7, 1), 30);
      const nowMs = Date.now();
      const sinceMs = nowMs - days * 24 * 3_600_000;
      const rows = await queryStore(
        `SELECT thread_id, thread_type, timestamp_ms, is_self, source FROM messages `
        + `WHERE timestamp_ms >= ${sqlNum(sinceMs)} ORDER BY thread_id, thread_type, timestamp_ms ASC`,
      );
      const latencies = [];
      const sentBySource = {};
      let inboundTotal = 0;
      let inboundReplied = 0;
      let threadCount = 0;
      let i = 0;
      while (i < rows.length) {
        const key = `${rows[i].thread_id}:${rows[i].thread_type}`;
        threadCount += 1;
        let pendingInbound = 0; // số tin đến đang chờ trả lời trong thread này
        let lastInboundMs = 0;
        let j = i;
        while (j < rows.length && `${rows[j].thread_id}:${rows[j].thread_type}` === key) {
          const r = rows[j];
          if (Number(r.is_self) === 0) {
            inboundTotal += 1;
            pendingInbound += 1;
            lastInboundMs = Number(r.timestamp_ms);
          } else {
            sentBySource[String(r.source || '')] = (sentBySource[String(r.source || '')] || 0) + 1;
            if (pendingInbound > 0) {
              latencies.push(Number(r.timestamp_ms) - lastInboundMs);
              inboundReplied += pendingInbound;
              pendingInbound = 0;
            }
          }
          j += 1;
        }
        i = j;
      }
      latencies.sort((a, b) => a - b);
      const pct = (p) => {
        if (!latencies.length) return null;
        const idx = Math.min(latencies.length - 1, Math.max(0, Math.ceil((p / 100) * latencies.length) - 1));
        return latencies[idx];
      };
      const medianMs = pct(50);
      const p90Ms = pct(90);
      const within = (ms) => (latencies.length ? latencies.filter((v) => v <= ms).length / latencies.length : null);
      const within5 = within(5 * 60_000);
      const within60 = within(60 * 60_000);
      return {
        windowDays: days,
        since: new Date(sinceMs).toISOString(),
        threadsWithMessages: threadCount,
        messagesInWindow: rows.length,
        inboundTotal,
        inboundReplied,
        replyRate: inboundTotal ? Math.round((inboundReplied / inboundTotal) * 1000) / 1000 : null,
        replySamples: latencies.length,
        medianReplyMs: medianMs,
        medianReplyMinutes: medianMs == null ? null : Math.round((medianMs / 60_000) * 10) / 10,
        p90ReplyMs: p90Ms,
        p90ReplyMinutes: p90Ms == null ? null : Math.round((p90Ms / 60_000) * 10) / 10,
        pctWithin5Min: within5 == null ? null : Math.round(within5 * 1000) / 1000,
        pctWithin60Min: within60 == null ? null : Math.round(within60 * 1000) / 1000,
        // Kho không phân biệt tin bot gửi qua sidecar với tin chủ tự gõ
        // (source chỉ có 'live'/'backfill'); mọi tin is_self=1 đều tính
        // là chủ gửi, kể cả tin bot. sentBySource chỉ để đối chiếu.
        sentBySource,
      };
    }
    case 'zalo_render_quick_message': {
      const template = String(args?.template || '');
      if (!template) throw new Error('thieu template');
      const threadId = args?.threadId ? validThreadId(args.threadId) : null;
      const threadType = args?.threadType != null ? validThreadType(args.threadType) : 0;
      const warnings = [];
      const replaced = {};
      let rendered = template;
      if (rendered.includes('{ten_khach}')) {
        let tenKhach = null;
        if (threadId && threadType === 0) {
          const u = await queryStore(`SELECT alias, display_name FROM users WHERE uid=${sqlStr(threadId)}`);
          if (u.length) tenKhach = (String(u[0].alias || '').trim()) || (String(u[0].display_name || '').trim()) || null;
        }
        if (tenKhach) {
          rendered = rendered.replaceAll('{ten_khach}', tenKhach);
          replaced.ten_khach = tenKhach;
        } else {
          warnings.push('không tra được tên khách cho {ten_khach} (cần threadId DM có trong bảng users) — giữ nguyên placeholder');
        }
      }
      if (rendered.includes('{ten_nv}')) {
        rendered = rendered.replaceAll('{ten_nv}', 'Tuấn Phong');
        replaced.ten_nv = 'Tuấn Phong';
      }
      if (rendered.includes('{ten_shop}')) {
        warnings.push('{ten_shop} chưa có tên shop — giữ nguyên placeholder, không tự đoán');
      }
      const leftover = [...new Set([...rendered.matchAll(/\{[a-z_]+\}/g)].map((m) => m[0]))];
      for (const ph of leftover) {
        if (!warnings.some((w) => w.includes(ph))) warnings.push(`placeholder chưa thay: ${ph}`);
      }
      return { template, rendered, replaced, warnings, threadId, threadType };
    }
    case 'zalo_get_thread_memory': {
      const threadId = validThreadId(args?.threadId);
      const threadType = validThreadType(args?.threadType);
      let rows;
      try {
        rows = await queryStore(
          `SELECT thread_id, thread_type, summary, pending, resolved, goals, tasks, participants, preferences, updated_at_ms `
          + `FROM thread_memory WHERE thread_id=${sqlStr(threadId)} AND thread_type=${threadType}`,
        );
      } catch (err) {
        if (String(err?.message || '').includes('no such table')) {
          return { found: false, threadId, threadType, memory: null, note: 'chưa có bảng thread_memory — chạy migration P2.5 trước' };
        }
        throw err;
      }
      if (!rows.length) return { found: false, threadId, threadType, memory: null };
      const r = rows[0];
      const memory = {
        threadId: String(r.thread_id),
        threadType: Number(r.thread_type),
        summary: String(r.summary || ''),
        pending: parseJsonList(r.pending),
        resolved: parseJsonList(r.resolved),
        goals: parseJsonList(r.goals),
        tasks: parseJsonList(r.tasks),
        participants: parseJsonList(r.participants),
        preferences: parseJsonObj(r.preferences),
        updatedAtMs: Number(r.updated_at_ms),
        updatedAt: r.updated_at_ms ? new Date(Number(r.updated_at_ms)).toISOString() : null,
      };
      return { found: true, threadId, threadType, memory, memoryBlock: buildMemoryBlock(memory) };
    }
    case 'zalo_update_thread_memory': {
      const threadId = validThreadId(args?.threadId);
      const threadType = validThreadType(args?.threadType);
      const rows = await queryStore(
        `SELECT msg_id, sender_uid, sender_name, text, msg_type, timestamp_ms, is_self FROM messages `
        + `WHERE thread_id=${sqlStr(threadId)} AND thread_type=${threadType} ORDER BY timestamp_ms DESC LIMIT 30`,
      );
      rows.reverse();
      const uids = [...new Set(rows.map((r) => String(r.sender_uid || '')).filter(Boolean))];
      const users = uids.length
        ? await queryStore(`SELECT uid, alias, display_name FROM users WHERE uid IN (${uids.map(sqlStr).join(',')})`)
        : [];
      const userByUid = new Map(users.map((u) => [String(u.uid), u]));
      const enriched = rows.map((r) => {
        const u = userByUid.get(String(r.sender_uid || ''));
        return { ...r, senderDisplay: u?.alias ? String(u.alias) : (u?.display_name ? String(u.display_name) : String(r.sender_name || '')) };
      });
      const fresh = extractSignals(enriched);
      let existing = null;
      try {
        const old = await queryStore(
          `SELECT summary, pending, resolved, goals, tasks, participants, preferences FROM thread_memory `
          + `WHERE thread_id=${sqlStr(threadId)} AND thread_type=${threadType}`,
        );
        if (old.length) existing = old[0];
      } catch (err) {
        if (!String(err?.message || '').includes('no such table')) throw err;
      }
      const merged = {
        summary: fresh.summary || (existing ? String(existing.summary || '') : ''),
        pending: mergeMemoryLists(existing ? parseJsonList(existing.pending) : [], fresh.pending),
        resolved: mergeMemoryLists(existing ? parseJsonList(existing.resolved) : [], fresh.resolved),
        goals: mergeMemoryLists(existing ? parseJsonList(existing.goals) : [], fresh.goals),
        tasks: mergeMemoryLists(existing ? parseJsonList(existing.tasks) : [], fresh.tasks),
        participants: mergeMemoryLists(existing ? parseJsonList(existing.participants) : [], fresh.participants),
        preferences: {
          self: fresh.preferences.self || (existing ? parseJsonObj(existing.preferences).self : null) || null,
          other: fresh.preferences.other || (existing ? parseJsonObj(existing.preferences).other : null) || null,
        },
      };
      const nowMs = Date.now();
      const memoryBlock = buildMemoryBlock(merged);
      await execStore(
        `INSERT INTO thread_memory (thread_id, thread_type, summary, pending, resolved, goals, tasks, participants, preferences, updated_at_ms) `
        + `VALUES (${sqlStr(threadId)}, ${threadType}, ${sqlStr(merged.summary)}, ${sqlStr(JSON.stringify(merged.pending))}, ${sqlStr(JSON.stringify(merged.resolved))}, ${sqlStr(JSON.stringify(merged.goals))}, ${sqlStr(JSON.stringify(merged.tasks))}, ${sqlStr(JSON.stringify(merged.participants))}, ${sqlStr(JSON.stringify(merged.preferences))}, ${nowMs}) `
        + `ON CONFLICT(thread_id, thread_type) DO UPDATE SET summary=excluded.summary, pending=excluded.pending, resolved=excluded.resolved, goals=excluded.goals, tasks=excluded.tasks, participants=excluded.participants, preferences=excluded.preferences, updated_at_ms=excluded.updated_at_ms;`,
      );
      return {
        updated: true,
        threadId,
        threadType,
        messagesScanned: rows.length,
        hadExistingMemory: Boolean(existing),
        extracted: {
          summary: merged.summary,
          pendingCount: merged.pending.length,
          resolvedCount: merged.resolved.length,
          goalsCount: merged.goals.length,
          tasksCount: merged.tasks.length,
          participants: merged.participants,
          preferences: merged.preferences,
        },
        memoryBlock,
        memoryBlockChars: memoryBlock.length,
      };
    }
    case 'zalo_send_text':
      return runSendTool(name, args);
    case 'zalo_send_voice':
      return runSendTool(name, args);
    case 'zalo_send_typing':
    case 'zalo_send_seen':
    case 'zalo_add_reaction':
    case 'zalo_pin_conversation':
    case 'zalo_set_mute':
    case 'zalo_create_reminder':
    case 'zalo_remove_reminder':
    case 'zalo_create_poll':
    case 'zalo_vote_poll':
    case 'zalo_send_friend_request': {
      // P3.2: luật cứng — phải đọc lịch sử thread trước khi gửi (TRƯỚC
      // guard để không tiêu token nhịp gửi khi bị chặn). create_poll dùng
      // groupId (nhóm), friend_request dùng userId (DM với người đó).
      const tid = String(args?.threadId ?? args?.groupId ?? args?.userId ?? '');
      const tt = name === 'zalo_create_poll' ? 1 : Number(args?.threadType);
      await assertContextRead(tid, tt);
      return handleInteraction(name, args, { bridgeCall, guard: sendGuard, ownerUid: OWNER_UID });
    }
    case 'zalo_list_reminders':
    case 'zalo_get_poll':
      // Chỉ đọc — không áp luật cứng P3.2.
      return handleInteraction(name, args, { bridgeCall, guard: sendGuard, ownerUid: OWNER_UID });
    case 'zalo_send_sticker':
    case 'zalo_send_link': {
      // P3.2: gui noi dung (sticker/link) — phai doc lich su thread truoc
      // khi gui (TRUOC guard de khong tieu token nhip gui khi bi chan).
      const tid = String(args?.threadId ?? '');
      const tt = Number(args?.threadType);
      await assertContextRead(tid, tt);
      return handleGroupTools(name, args, { bridgeCall, guard: sendGuard, ownerUid: OWNER_UID });
    }
    case 'zalo_forward_message': {
      // P3.2 cho tung thread dich (forward gui noi dung vao moi thread).
      const ids = Array.isArray(args?.threadIds) ? args.threadIds : [];
      const tt = Number(args?.threadType);
      for (const id of ids) await assertContextRead(String(id), tt);
      return handleGroupTools(name, args, { bridgeCall, guard: sendGuard, ownerUid: OWNER_UID });
    }
    case 'zalo_change_group_name':
    case 'zalo_add_user_to_group':
    case 'zalo_remove_user_from_group':
    case 'zalo_add_group_deputy':
    case 'zalo_remove_group_deputy':
    case 'zalo_get_pending_group_members':
    case 'zalo_review_pending_member':
    case 'zalo_enable_group_link':
    case 'zalo_disable_group_link':
    case 'zalo_get_group_link_detail':
    case 'zalo_create_group':
    case 'zalo_invite_user_to_groups':
    case 'zalo_join_group_link':
    case 'zalo_lock_poll':
    case 'zalo_add_poll_options':
    case 'zalo_create_note':
    case 'zalo_get_cloud_message':
    case 'zalo_update_profile_bio':
    case 'zalo_update_active_status':
    case 'zalo_accept_friend_request':
    case 'zalo_get_group_chat_history':
      // Quan ly nhom / poll / ghi chu / ho so / ket ban / doc live (dot B):
      // guard + confirmed (neu dangerous) chay trong handleGroupTools.
      // Khong ap P3.2 — cac tool nay khong gui noi dung tin nhan.
      return handleGroupTools(name, args, { bridgeCall, guard: sendGuard, ownerUid: OWNER_UID });
    case 'zalo_recall_message': {
      // Thu hoi tin do chinh bot gui, qua Control API POST /recall (lenh
      // undo cua sidecar). GIOI HAN: send khong tra msgId nen bat buoc
      // nguoi dung cung cap ca msgId VA cliMsgId (lay tu lich su tin tho).
      const threadId = String(args?.threadId || '');
      const threadType = Number(args?.threadType);
      if (!threadId) throw new Error('thieu threadId');
      if (threadType !== 0 && threadType !== 1) throw new Error('threadType phai la 0 (rieng) hoac 1 (nhom)');
      const msgId = String(args?.msgId || '').trim();
      const cliMsgId = String(args?.cliMsgId || '').trim();
      if (!/^\d+$/.test(msgId) || !/^\d+$/.test(cliMsgId)) {
        throw new Error('can ca msgId VA cliMsgId (chu so) — lenh send khong tra msgId nen lay ca hai tu tin tho trong lich su; thieu mot trong hai thi khong thu hoi duoc');
      }
      if (args?.confirmed !== true) throw new Error('thu hoi tin can xac nhan ro rang (confirmed=true) — chi true khi user da duyet ro viec thu hoi tin nay');
      await assertContextRead(threadId, threadType); // P3.2, truoc guard
      sendGuard.assertSendAllowed({ actorUid: OWNER_UID, threadId, threadType });
      return httpControlPost('/recall', { threadId, threadType, msgId, cliMsgId, actor: OWNER_UID });
    }
    case 'zalo_search_kb':
      // P3.4: tìm từ khóa trong KB Markdown (chỉ đọc file local).
      return handleKb(name, args);
    case 'zalo_get_settings':
    case 'zalo_set_settings':
      // P3.9: đọc/ghi 3 toggle Auto AI chat + HITL + Gui file/anh (set chỉ chủ nhân —
      // handleSettings kiểm tra ctx.ownerUid).
      return handleSettings(name, args, { ownerUid: OWNER_UID });
    case 'zalo_create_pending_reply':
    case 'zalo_list_pending_replies':
    case 'zalo_claim_pending_reply':
    case 'zalo_decide_pending_reply':
    case 'zalo_expire_pending_replies':
      // P3.3: hàng chờ duyệt nháp (chỉ ghi kho local, không gửi tin).
      return handlePending(name, args, { ownerUid: OWNER_UID });
    case 'zalo_send_file':
      // 08/12/2026: gui file/anh bat ky — P3.2 + guard + cong tac send_file
      // (trong handleSendFile, theo dung thu tu).
      return handleSendFile(name, args, { bridgeCall, guard: sendGuard, ownerUid: OWNER_UID, assertContextRead });
    case 'zalo_make_file':
    case 'zalo_pdf':
    case 'zalo_media':
      return runFileTool(name, args);
    case 'zalo_web_search':
      return lookupWebSearch(args || {});
    case 'zalo_web_read':
      return lookupWebRead(args || {});
    case 'zalo_academic_search':
      return lookupAcademic(args || {});
    case 'zalo_weather':
      return lookupWeather(args || {});
    case 'zalo_exchange_rate':
      return lookupExchangeRate(args || {});
    case 'zalo_dictionary':
      return lookupDictionary(args || {});
    case 'zalo_species':
      return lookupSpecies(args || {});
    default:
      // Công cụ gửi đã viết sẵn nhưng đang TẮT: từ chối rõ ràng, không chạy.
      if (SEND_TOOLS_DISABLED.some((t) => t.name === name)) {
        throw new Error(`cong cu gui dang tat (P1): ${name} da viet san nhung chua duyet mo — can duyet rieng tung cong cu gui truoc khi mo`);
      }
      // Công cụ tạo file đã viết sẵn nhưng đang TẮT (P2): từ chối rõ ràng, không chạy.
      if (FILE_TOOLS_DISABLED.some((t) => t.name === name)) {
        throw new Error(`cong cu tao file dang tat (P2): ${name} da viet san nhung chua duyet mo — can duyet rieng tung cong cu truoc khi mo`);
      }
      throw new Error(`cong cu khong ton tai trong adapter v1.9 (80 tool): ${name}`);
  }
}

// ---------------------------------------------------------------------------
// Công cụ GỬI — `zalo_send_text` ĐÃ MỞ (duyệt riêng 08:25 09/11), `zalo_send_voice`
// ĐÃ MỞ 11/11/2026 (user duyệt mở cả 4 tool còn lại). Cả hai đã thêm vào TOOLS
// + case runTool (gọi runSendTool) + ALLOWED_TOOLS ở client.py. Danh sách
// TẮT bên dưới hiện RỖNG (giữ lại để sau này tắt/mở tool gửi mới theo cùng
// cơ chế: tools/list KHÔNG trả tên trong này, tools/call từ chối).
// Mỗi lần gửi đều qua lớp chặn (guard.mjs) TRƯỚC khi gọi cầu nối, và cầu
// nối ghi audit cặp attempted → succeeded/failed cho thao tác gửi.
// Lưu ý: lệnh `send` của cầu trả ack ok:true nhưng KHÔNG trả msgId — muốn
// thu hồi tin đã gửi phải lấy msgId từ nơi khác (xem file 14).
// ---------------------------------------------------------------------------
const SEND_TOOLS_DISABLED = [];

// Chưa được gọi từ bất cứ đâu (tools/call chặn trước). Chỉ chạy khi công
// cụ được duyệt mở và thêm case vào runTool.
async function runSendTool(name, args) {
  const threadId = String(args?.threadId || '');
  const threadType = Number(args?.threadType);
  // P3.2: luật cứng — đọc lịch sử trước khi gửi; đặt TRƯỚC guard để lần
  // gửi bị chặn không tiêu token nhịp gửi.
  await assertContextRead(threadId, threadType);
  sendGuard.assertSendAllowed({ actorUid: OWNER_UID, threadId, threadType });
  if (name === 'zalo_send_text') {
    let text = String(args?.text || '');
    if (!text) throw new Error('thieu text');
    if (text.length > 2000) throw new Error('text qua 2000 ky tu (cau noi tu chia chunk, nhung adapter gioi han 2000 moi lan goi)');
    // P2.1: mention — tag theo UID da tra truoc (khong doan UID tu ten).
    // resolveMention tra warning (ten trung) thi van gui khong tag.
    let mentionWarning = null;
    if (args?.mention != null) {
      const resolved = resolveMention(text, args.mention);
      // resolveMention tra {text, msg, mentions, warning}; lay text, giu
      // text goc neu tra ve rong — khong bao gio gui tin khong co text.
      text = resolved.text ?? resolved.msg ?? text;
      if (!text) throw new Error('text rong sau khi xu ly mention');
      mentionWarning = resolved.warning || null;
      // resolved.mentions KHONG chuyen sang cau noi: cau 'send' tu dao
      // @Ten trong text qua danh ba thanh vien (hermes-bridge.js:1042-1057).
      if (mentionWarning) console.warn(`[zalo-sidecar-mcp] mention: ${mentionWarning}`);
    }
    const fields = { threadId, threadType, text };
    // P2.1: quote — chuan hoa dung shape zca-js; thieu id thi gui khong quote.
    if (args?.quote) {
      const quote = buildQuote(args.quote);
      if (quote) fields.quote = quote;
    }
    const sent = await bridgeCall('send', fields);
    if (args?.mention != null) return { sent, ...(mentionWarning ? { mentionWarning } : {}) };
    return sent;
  }
  if (name === 'zalo_send_voice') {
    const voiceUrl = String(args?.voiceUrl || '').trim();
    if (!/^https?:\/\//.test(voiceUrl)) throw new Error('voiceUrl phai la link http/https cong khai');
    const ttl = Math.max(Number(args?.ttl) || 0, 0);
    return bridgeCall('invoke', { method: 'sendVoice', args: [{ voiceUrl, ttl }, threadId, threadType] });
  }
  throw new Error(`cong cu gui chua viet: ${name}`);
}

// ---------------------------------------------------------------------------
// Công cụ TẠO FILE — cả 3 ĐÃ MỞ 11/11/2026 (user duyệt mở cả 4 tool còn
// lại): `zalo_make_file` + `zalo_pdf` (đã cài python-pptx/pymupdf/pdf2docx
// cùng ngày, wrapper chạy được thật) + `zalo_media` (đổi nghĩa: gửi file
// ảnh/video đã có sẵn trong ~/workspace, adapter không tự vẽ/tạo AI).
// Cả 3 đã thêm vào TOOLS + case runTool (gọi runFileTool) + ALLOWED_TOOLS
// ở client.py. Danh sách TẮT bên dưới hiện RỖNG (giữ lại để sau này tắt/mở
// tool tạo file mới theo cùng cơ chế).
// Đường gửi tệp: lệnh `send` của cầu chỉ gửi chữ, không có đính kèm — nên
// runFileTool gửi qua bridge `invoke sendMessage` kèm attachments (đường
// bản gốc dùng; cầu nối cho phép + ghi audit, xem hermes-bridge.js:1278).
// Control API /control/send-file KHÔNG dùng được trên máy này (outboxDir
// null vì không có HERMES_HOME). Tệp tạo trong thư mục tạm rồi xoá sau
// khi gửi xong (như bản gốc); nếu cầu nối hết giờ chờ mà chưa xác nhận thì
// GIỮ thư mục tạm lại và báo "chưa xác nhận — đừng làm lại".
// ---------------------------------------------------------------------------
const FILE_TOOLS_DISABLED = [];

// Chạy một wrapper Python (bin/make_file.py / bin/pdf_tool.py) với args JSON,
// trả đường dẫn tệp đã tạo. Wrapper in một dòng JSON {"path": ...} hoặc
// {"error": ...} ra stdout.
function runPythonWrapper(script, payload) {
  return new Promise((resolve, reject) => {
    const argFile = join(tmpdir(), `zalo-wrapper-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    writeFile(argFile, JSON.stringify(payload), 'utf8').then(() => {
      execFile('python3', [script, argFile], { timeout: 120_000 }, (err, stdout, stderr) => {
        rm(argFile, { force: true }).catch(() => {});
        if (err) return reject(new Error(`chay ${basename(script)} loi: ${String(stderr || '').trim() || err.message}`));
        try {
          const out = JSON.parse(String(stdout).trim());
          if (out.error) return reject(new Error(out.error));
          if (!out.path) return reject(new Error('wrapper khong tra duong dan tep'));
          resolve(out.path);
        } catch {
          reject(new Error(`wrapper tra du lieu khong doc duoc: ${String(stdout).slice(0, 200)}`));
        }
      });
    }).catch(reject);
  });
}

// Chưa được gọi từ bất cứ đâu (tools/call chặn trước). Chỉ chạy khi công
// cụ được duyệt mở và thêm case vào runTool.
async function runFileTool(name, args) {
  const threadId = String(args?.threadId || '');
  const threadType = Number(args?.threadType);
  // P3.2: luật cứng — đọc lịch sử trước khi gửi; đặt TRƯỚC guard để lần
  // gửi bị chặn không tiêu token nhịp gửi.
  await assertContextRead(threadId, threadType);
  // Tạo file rồi gửi — vẫn là gửi: qua lớp chặn TRƯỚC mọi thứ khác.
  sendGuard.assertSendAllowed({ actorUid: OWNER_UID, threadId, threadType });
  // Cong tac gui file/anh (send_file, mac dinh TAT): chan ca 3 tool gui
  // file cu (zalo_media / zalo_make_file / zalo_pdf) khi cong tac TAT —
  // bat cong tac tren dashboard roi gui lai.
  await assertSendFileEnabled();
  const caption = String(args?.caption || '').trim();
  if (name === 'zalo_media') {
    // Gui anh/video DA CO SAN trong ~/workspace (tao bang cong cu media cua
    // Muse o tang chat). Adapter khong tu ve/tao anh/video AI — ban goc dung
    // provider cua Hermes, khong co o day. Chi nhan tep trong ~/workspace.
    const raw = String(args?.file || args?.path || '').trim();
    if (!raw) throw new Error('thieu file (duong dan anh/video trong ~/workspace)');
    const filePath = raw.startsWith('~/') ? join(homedir(), raw.slice(2)) : raw;
    const resolved = resolve(filePath);
    const ws = join(homedir(), 'workspace');
    if (resolved !== ws && !resolved.startsWith(ws + sep)) {
      throw new Error('chi gui tep trong ~/workspace');
    }
    const ext = extname(resolved).toLowerCase();
    const MEDIA_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.heic', '.mp4', '.mov', '.m4v', '.avi', '.mkv', '.webm'];
    if (!MEDIA_EXTS.includes(ext)) throw new Error(`chi gui anh/video (duoi cho phep: ${MEDIA_EXTS.join(', ')}), nhan duoc '${ext || '(khong duoi)'}'`);
    let st;
    try {
      st = await stat(resolved);
    } catch {
      throw new Error(`khong thay tep '${raw}'`);
    }
    if (!st.isFile()) throw new Error(`'${raw}' khong phai tep thuong`);
    const res = await bridgeCall('invoke', { method: 'sendMessage', args: [{ msg: caption, attachments: [resolved] }, threadId, threadType] });
    return { sent: res, file: resolved };
  }
  const workdir = await mkdtemp(join(tmpdir(), name === 'zalo_pdf' ? 'zalo-pdf-' : 'zalo-file-'));
  let sentOk = false;
  let attempted = false; // true = da goi cau noi (co the dang gui do) -> giu tep tam lai
  try {
    let outPath;
    if (name === 'zalo_make_file') {
      const fmt = String(args?.format || '').toLowerCase().replace(/^\./, '');
      if (!['docx', 'pptx', 'xlsx', 'pdf', 'md'].includes(fmt)) throw new Error('format chi co: docx, pptx, xlsx, pdf, md');
      const title = String(args?.title || '').trim();
      if (title.length > 200) throw new Error('tieu de dai qua 200 ky tu');
      const content = args?.content != null ? String(args.content) : undefined;
      if (content != null && content.length > 30000) throw new Error('noi dung dai qua 30000 ky tu — chia thanh nhieu tep nho hon');
      outPath = await runPythonWrapper(join(HERE, 'make_file.py'), {
        format: fmt, title, directory: workdir,
        filename: args?.filename ? String(args.filename) : undefined,
        content, slides: args?.slides, sheets: args?.sheets,
      });
    } else if (name === 'zalo_pdf') {
      const action = String(args?.action || '');
      if (!['to_word', 'merge', 'split'].includes(action)) throw new Error('action phai la to_word, merge hoac split');
      const files = Array.isArray(args?.files) ? args.files.map((f) => String(f)) : (args?.file ? [String(args.file)] : []);
      if (!files.length) throw new Error('can `files` — danh sach duong dan tep PDF trong ~/workspace');
      outPath = await runPythonWrapper(join(HERE, 'pdf_tool.py'), {
        action, files, pages: String(args?.pages || ''), directory: workdir,
      });
    } else {
      throw new Error(`cong cu tao file chua viet: ${name}`);
    }
    attempted = true;
    const res = await bridgeCall('invoke', { method: 'sendMessage', args: [{ msg: caption, attachments: [outPath] }, threadId, threadType] });
    sentOk = true;
    return { sent: res, file: outPath };
  } catch (err) {
    if (!sentOk && attempted) {
      // Da goi cau noi ma chua xac nhan: giu thu muc tam lai de khoi cat ngang
      // lan gui dang do, bao ro duong dan.
      err.message = `${err?.message || err} (tep tam giu lai o ${workdir} — dung gui lai khi chua xac nhan)`;
    }
    throw err;
  } finally {
    // Gui xong hoac loi truoc khi goi cau noi (sai tham so/wrapper loi):
    // xoa thu muc tam. Chi giu lai khi da goi cau noi ma chua xac nhan.
    if (sentOk || !attempted) await rm(workdir, { recursive: true, force: true }).catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// MCP qua stdio (JSON-RPC 2.0, mỗi dòng một message)
// ---------------------------------------------------------------------------

const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26'];

function sendResult(id, result) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`);
}

function sendError(id, code, message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } })}\n`);
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') return;
  const id = msg.id;
  const isNotification = id === undefined || id === null;
  if (typeof msg.method === 'string' && msg.method.startsWith('notifications/')) return;
  if (typeof msg.method !== 'string') {
    if (!isNotification) sendError(id, -32600, 'thieu method');
    return;
  }
  try {
    switch (msg.method) {
      case 'initialize': {
        const requested = msg.params?.protocolVersion;
        const protocol = PROTOCOLS.includes(requested) ? requested : '2025-11-25';
        sendResult(id, {
          protocolVersion: protocol,
          capabilities: { tools: {} },
          serverInfo: { name: 'zalo-sidecar-mcp', version: '0.2.3' },
        });
        return;
      }
      case 'ping':
        sendResult(id, {});
        return;
      case 'tools/list':
        sendResult(id, { tools: TOOLS, nextCursor: null });
        return;
      case 'tools/call': {
        const toolName = msg.params?.name;
        const args = msg.params?.arguments || {};
        if (typeof toolName === 'string' && SEND_TOOLS_DISABLED.some((t) => t.name === toolName)) {
          sendResult(id, {
            content: [{ type: 'text', text: `error: cong cu gui dang tat (P1): ${toolName} da viet san nhung chua duyet mo — can duyet rieng tung cong cu gui truoc khi mo` }],
            isError: true,
          });
          return;
        }
        if (typeof toolName === 'string' && FILE_TOOLS_DISABLED.some((t) => t.name === toolName)) {
          sendResult(id, {
            content: [{ type: 'text', text: `error: cong cu tao file dang tat (P2): ${toolName} da viet san nhung chua duyet mo — can duyet rieng tung cong cu truoc khi mo` }],
            isError: true,
          });
          return;
        }
        if (typeof toolName !== 'string' || !TOOLS.some((t) => t.name === toolName)) {
          sendResult(id, {
            content: [{ type: 'text', text: `error: cong cu khong ton tai trong adapter v1.8 (79 tool): ${toolName}` }],
            isError: true,
          });
          return;
        }
        try {
          const result = await runTool(toolName, args);
          sendResult(id, {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          });
        } catch (err) {
          sendResult(id, {
            content: [{ type: 'text', text: `error: ${err?.message || err}` }],
            isError: true,
          });
        }
        return;
      }
      default:
        if (!isNotification) sendError(id, -32601, `method khong ho tro: ${msg.method}`);
    }
  } catch (err) {
    if (!isNotification) sendError(id, -32603, String(err?.message || err));
  }
}

async function main() {
  await connectBridge();
  console.error('[zalo-sidecar-mcp] da noi cau WebSocket 3873 (v1.8, 79 tool: 22 doc + gui chu + gui thoai + ket ban + 11 tuong tac/nhac viec/poll + 3 tao file/gui media + 7 tra cuu + 1 KB + 2 cai dat + 5 hang cho nhap + 24 quan ly nhom/poll/ghi chu/gui/ho so/ket ban/lich su live + 1 thu hoi tin; khong con tool nao tat)');
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    handleMessage(msg).catch((err) => {
      console.error(`[zalo-sidecar-mcp] loi xu ly message: ${err?.message || err}`);
    });
  });
  rl.on('close', () => {
    try { ws?.close(); } catch { /* dang dong */ }
    process.exit(0);
  });
}

main().catch((err) => {
  console.error(`error: ${err?.message || err}`);
  process.exit(1);
});
