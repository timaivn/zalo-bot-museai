/**
 * bin/send-file.mjs — tool gui file/anh bat ky (zalo_send_file) + cong tac
 * send_file (08/12/2026).
 *
 * 1 tool thay vi tach 2: zca-js xu ly anh/file chung mot duong attachments
 * trong sendMessage (handleAttachment -> uploadAttachment: anh -> photo,
 * video -> video, con lai -> others). Caption gui kem trong cung 1 lenh
 * sendMessage({ msg, attachments }) — dung cach zalo_media da lam tu 11/11.
 *
 * Cong tac send_file (bang settings SQLite, mac dinh TAT — fail-closed):
 * adapter doc lai moi lan goi qua getSetting (queryStore mode=ro), khong
 * cache. Dashboard artifact (dashboard-zalo-bot) bat/tat qua
 * zalo_get_settings / zalo_set_settings (duong ghi duy nhat, chi chu nhan).
 * Tat ca tool gui file (zalo_send_file, zalo_media, zalo_make_file,
 * zalo_pdf) deu bi chan khi cong tac TAT — server.mjs goi
 * assertSendFileEnabled() trong runFileTool sau guard.
 *
 * An toan duong dan: chi file trong ~/workspace hoac /tmp (file tam cua
 * Muse); chan .env, session.json, *.sqlite, ~/.ssh, credentials, *.pem /
 * *.key; giai symlink (realpath) roi kiem tra lai — tranh symlink thoat
 * ra ngoai. Gioi han kich thuoc cua adapter (CHUA XAC MINH gioi han that
 * cua Zalo — zca-js doc tu co may chu sharefile.max_size_share_file_v3):
 * anh 20 MB, file/video 100 MB.
 *
 * Gioi han thu hoi: lenh send/invoke cua cau noi KHONG tra msgId — thu hoi
 * tin file/anh gap cung gioi han nhu tin chu (can user cung cap msgId +
 * cliMsgId tu lich su). Xem zalo_recall_message.
 */

import { stat as fsStat, realpath as fsRealpath } from 'node:fs/promises';
import { extname, join, resolve, sep, basename } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { getSetting } from './settings.mjs';

export const SEND_FILE_FLAG = 'send_file';
// Gioi han cua adapter (CHUA XAC MINH gioi han that cua Zalo — nguon phu
// noi Zalo cho toi 1 GB/tep; adapter dat muc than trong hon, xem bao cao).
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MB (file + video)
// Hotfix 08/12/2026 (giua trua, sau lan gui 13:02 that bai): gioi han cho
// cua bridgeCall mac dinh chi 60s (server.mjs) — lenh invoke gui file hom
// 13:02 chi toi duoc cau noi luc 13:02:45 (muon ~58s sau khi goi), chi con
// ~2s cho phan tai file len nen tin file khong toi (chi tin chu toi).
// Gui file can cho lau hon: 180s cho moi lenh invoke sendMessage kem tep.
export const SEND_FILE_TIMEOUT_MS = 180_000; // 180 giay

export const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.heic'];
export const VIDEO_EXTS = ['.mp4', '.mov', '.m4v', '.avi', '.mkv', '.webm'];

/** Loai tep theo duoi (de bao cao + ap gioi han kich thuoc dung). */
export function detectFileKind(ext) {
  const e = String(ext || '').toLowerCase();
  if (IMAGE_EXTS.includes(e)) return 'image';
  if (VIDEO_EXTS.includes(e)) return 'video';
  return 'file';
}

const BLOCKED_BASENAMES = new Set(['.env', 'session.json']);
const BLOCKED_EXTS = new Set(['.sqlite', '.sqlite-wal', '.sqlite-shm', '.pem', '.key']);

/** Ly do chan (null = duoc phep). Kiem tren ca duong dan goc va duong dan that sau realpath. */
function blockedReason(p) {
  const parts = p.split(sep);
  if (parts.includes('.ssh')) return 'khong gui tep trong ~/.ssh';
  if (parts.some((x) => x.toLowerCase().includes('credential'))) return 'khong gui tep chua credential';
  const base = basename(p);
  if (BLOCKED_BASENAMES.has(base)) return `khong gui tep '${base}'`;
  if (base.startsWith('.env.')) return 'khong gui tep .env';
  const ext = extname(p).toLowerCase();
  if (BLOCKED_EXTS.has(ext)) return `khong gui tep duoi '${ext}'`;
  return null;
}

function insideRoot(p, root) {
  return p === root || p.startsWith(root + sep);
}

/** Kiem duong dan nguoi dung gui (chua giai symlink): tuyet doi, trong ~/workspace hoac /tmp, khong bi chan. */
export function validateSendFilePath(raw, { workspaceDir, tmpDir } = {}) {
  const ws = resolve(workspaceDir || join(homedir(), 'workspace'));
  const tmp = resolve(tmpDir || tmpdir());
  const input = String(raw || '').trim();
  if (!input) throw new Error('thieu file (duong dan tuyet doi tren VM)');
  if (!input.startsWith('/') && !input.startsWith('~/')) {
    throw new Error('can duong dan tuyet doi (vd. ~/workspace/anh.jpg hoac /tmp/tep.pdf)');
  }
  const expanded = input.startsWith('~/') ? join(homedir(), input.slice(2)) : input;
  const resolved = resolve(expanded);
  if (!insideRoot(resolved, ws) && !insideRoot(resolved, tmp)) {
    throw new Error('chi gui tep trong ~/workspace hoac /tmp');
  }
  const reason = blockedReason(resolved);
  if (reason) throw new Error(reason);
  return resolved;
}

/** Kiem lai duong dan THAT sau realpath (chan symlink thoat ra ngoai). */
export function validateSendFileRealPath(real, { workspaceDir, tmpDir } = {}) {
  const ws = resolve(workspaceDir || join(homedir(), 'workspace'));
  const tmp = resolve(tmpDir || tmpdir());
  const r = resolve(real);
  if (!insideRoot(r, ws) && !insideRoot(r, tmp)) {
    throw new Error('tep that nam ngoai ~/workspace hoac /tmp (symlink thoat ra ngoai)');
  }
  const reason = blockedReason(r);
  if (reason) throw new Error(reason);
  return r;
}

/** Gioi han kich thuoc cua adapter: anh 20 MB, file/video 100 MB. */
export function checkFileSize(kind, sizeBytes) {
  const limit = kind === 'image' ? MAX_IMAGE_BYTES : MAX_FILE_BYTES;
  const label = kind === 'image' ? 'anh' : kind === 'video' ? 'video' : 'file';
  if (sizeBytes > limit) {
    throw new Error(
      `${label} qua lon (${(sizeBytes / 1024 / 1024).toFixed(1)} MB > gioi han ${limit / 1024 / 1024} MB cua adapter)`,
    );
  }
  return true;
}

/** Cong tac co dang BAT khong (doc lai moi lan, khong cache; thieu = TAT). */
export async function isSendFileEnabled({ getSetting: read = getSetting } = {}) {
  const v = await read(SEND_FILE_FLAG);
  return String(v || '').trim().toLowerCase() === 'on';
}

/** Chan ro rang khi cong tac TAT (loi de hieu, khong gui len). */
export async function assertSendFileEnabled(opts = {}) {
  if (!(await isSendFileEnabled(opts))) {
    throw new Error(
      'tinh nang gui file/anh qua Zalo dang TAT (cong tac send_file) — bat cong tac "Gui file/anh qua Zalo" tren dashboard (muc AI tu dong) roi gui lai',
    );
  }
}

export const SEND_FILE_TOOLS = [
  {
    name: 'zalo_send_file',
    description:
      'Gui 1 file bat ky DA CO SAN (anh, video, docx/pdf/xlsx/zip...) vao mot hoi thoai Zalo, kem caption tuy chon trong cung 1 lenh sendMessage. Chi nhan duong dan tuyet doi tren VM, trong ~/workspace hoac /tmp; chan .env, session.json, *.sqlite, ~/.ssh, credentials, *.pem/*.key. Gioi han cua adapter: anh 20 MB, file/video 100 MB (CHUA XAC MINH gioi han that cua Zalo). CONG TAC: chi gui duoc khi cong tac send_file dang BAT (mac dinh TAT) — tat thi tu choi ro rang, khong gui len. Qua guard + luat P3.2 (doc lich su truoc). GIOI HAN THU HOI: lenh send khong tra msgId — muon thu hoi phai lay msgId + cliMsgId tu lich su (xem zalo_recall_message). Moi lan gui that van can duyet dung tep + noi dung truoc.',
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string', description: 'Duong dan tuyet doi cua tep tren VM, vd. ~/workspace/bao-cao.pdf hoac /tmp/anh.jpg' },
        caption: { type: 'string', description: 'Loi nhan kem khi gui tep (tuy chon)' },
        threadId: { type: 'string', description: 'ID nhom hoac ID nguoi chat' },
        threadType: { type: 'integer', description: '0 = nhan rieng, 1 = nhom', enum: [0, 1] },
      },
      required: ['file', 'threadId', 'threadType'],
      additionalProperties: false,
    },
  },
];

/**
 * Handler zalo_send_file. Thu tu: P3.2 (doc lich su) -> guard -> cong tac
 * send_file -> kiem duong dan -> stat -> realpath + kiem lai -> gioi han
 * kich thuoc -> goi cau noi (invoke sendMessage, attachments=[duong dan],
 * timeout rieng 180s — hotfix 08/12/2026, mac dinh 60s khong du).
 * ctx: { bridgeCall, guard, ownerUid, assertContextRead, getSetting?,
 * stat?, realpath?, workspaceDir?, tmpDir? } (stat/realpath/getSetting chi
 * de test chen mock; production dung mac dinh).
 */
export async function handleSendFile(name, args = {}, ctx = {}) {
  if (name !== 'zalo_send_file') throw new Error(`tool gui file khong ton tai: ${name}`);
  const threadId = String(args?.threadId || '');
  const threadType = Number(args?.threadType);
  if (!threadId) throw new Error('thieu threadId');
  if (threadType !== 0 && threadType !== 1) throw new Error('threadType phai la 0 (rieng) hoac 1 (nhom)');
  // P3.2 truoc guard (giong runFileTool) — lan gui bi chan khong tieu token nhip gui.
  await ctx.assertContextRead(threadId, threadType);
  ctx.guard.assertSendAllowed({ actorUid: ctx.ownerUid, threadId, threadType });
  await assertSendFileEnabled({ getSetting: ctx.getSetting });
  const resolved = validateSendFilePath(args?.file, { workspaceDir: ctx.workspaceDir, tmpDir: ctx.tmpDir });
  const statFn = ctx.stat || fsStat;
  const realpathFn = ctx.realpath || fsRealpath;
  let st;
  try {
    st = await statFn(resolved);
  } catch {
    throw new Error(`khong thay tep '${args?.file}'`);
  }
  if (!st.isFile()) throw new Error(`'${args?.file}' khong phai tep thuong`);
  const real = await realpathFn(resolved);
  validateSendFileRealPath(real, { workspaceDir: ctx.workspaceDir, tmpDir: ctx.tmpDir });
  const kind = detectFileKind(extname(real));
  checkFileSize(kind, st.size);
  const caption = String(args?.caption || '').trim();
  // Hotfix 08/12/2026: cho rieng lenh gui file 180s (mac dinh bridgeCall
  // chi 60s — khong du cho phan tai file len khi cau noi cham). Ghi thoi
  // gian thuc te vao stderr + tra ve invoke_ms de lan sau chan doan duoc.
  const t0 = Date.now();
  console.error(`[send-file] bat dau invoke sendMessage (${kind}, ${st.size} byte, timeout ${SEND_FILE_TIMEOUT_MS / 1000}s)`);
  const res = await ctx.bridgeCall('invoke', {
    method: 'sendMessage',
    args: [{ msg: caption, attachments: [real] }, threadId, threadType],
  }, { timeoutMs: SEND_FILE_TIMEOUT_MS });
  const invokeMs = Date.now() - t0;
  console.error(`[send-file] xong invoke sendMessage sau ${invokeMs} ms`);
  return { sent: res, file: real, kind, size_bytes: st.size, invoke_ms: invokeMs };
}
