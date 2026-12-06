/**
 * KB Markdown + tim tu khoa (P3.4, dot 3) — CHI DOC, KHONG WIRING.
 *
 * Module doc lap: doc cac file Markdown trong thu muc KB
 * (mac dinh ~/workspace/goals/zalo-connection-maintenance/kb/, doi qua
 * bien moi truong ZALO_KB_DIR) va tim theo tu khoa, khong phan biet
 * dau / hoa-thuong. KHONG tu wiring vao server.mjs — coordinator se
 * wiring sau (giong cach lookup.mjs / interactions.mjs export TOOLS +
 * handle* de server.mjs import).
 *
 * Luat grounding: chi tra loi tu cac muc KB. Khong muc nao khop thi
 * `grounded: false` ("chua co can cu") — khong tu bia cau tra loi.
 * Ket qua tra ve duoc che PII (SĐT/email) truoc khi tra, du KB da che
 * san khi ghi file.
 *
 * Dinh dang muc KB trong file .md (xem kb/README.md):
 *   ## KB-T01 — Tieu de muc
 *   - **Khach hay hoi:** ...
 *   - **Tra loi mau:** ...
 *   - **Can cu:** ...
 *   - **Nguon:** ...
 *   - **Trang thai:** ...
 *   - **Tu khoa:** ...
 */

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));

// bin/ -> custom.zalo-sidecar/ -> custom-connectors/ -> workspace/
export const DEFAULT_KB_DIR = join(MODULE_DIR, '..', '..', '..', 'goals', 'zalo-connection-maintenance', 'kb');

export function resolveKbDir() {
  return process.env.ZALO_KB_DIR || DEFAULT_KB_DIR;
}

const MAX_EXCERPT_CHARS = 500;
const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;

/** Nhom tu dong nghia (da bo dau, viet thuong). Chi mo rong o muc token. */
const SYNONYM_GROUPS = [
  ['thue', 'muon'],
  ['mua', 'ban'],
  ['gia', 'tien'],
  ['biet thu', 'villa'],
  ['coc', 'dat coc'],
  ['phi', 'hoa hong'],
  ['can ho', 'chung cu'],
];

/** Bo dau tieng Viet + viet thuong, giu lai chu/so (vd. "2N" -> "2n"). */
export function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function tokenize(normalized) {
  return normalized.split(/[^a-z0-9]+/).filter(Boolean);
}

/** Mo rong moi token query bang cac tu dong nghia trong cung nhom. */
function expandToken(token) {
  for (const group of SYNONYM_GROUPS) {
    if (group.includes(token)) return group;
  }
  return [token];
}

/** Che SĐT / email / chuoi so dai trong chuoi tra ve (phong thu them). */
export function maskPii(text) {
  return String(text || '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .replace(/0\d{2,3}[\s.]?\d{3}[\s.]?\d{3,4}/g, '[sdt]')
    .replace(/\b\d{9,}\b/g, '[so]');
}

/** Tach cac muc KB (## KB-xxx — tieu de) tu mot file Markdown. */
export function parseKbFile(filePath, fileName) {
  const raw = readFileSync(filePath, 'utf8');
  const entries = [];
  // Cat theo dong tieu de muc: ## KB-T01 — ...
  const parts = raw.split(/^##\s+(KB-[A-Z]+\d+)\s*[—–-]\s*(.*)$/m);
  // parts[0] = mo dau file; sau do lap lai [id, tieu de, than muc]
  for (let i = 1; i + 2 < parts.length; i += 3) {
    const id = (parts[i] || '').trim();
    const title = (parts[i + 1] || '').trim();
    const body = (parts[i + 2] || '').trim();
    if (!id || !body) continue;
    entries.push({
      id,
      file: fileName,
      title,
      question: extractField(body, 'Khách hay hỏi') || extractField(body, 'Khach hay hoi') || '',
      answer: extractField(body, 'Trả lời mẫu') || extractField(body, 'Tra loi mau') || '',
      evidence: extractField(body, 'Căn cứ') || extractField(body, 'Can cu') || '',
      source: extractField(body, 'Nguồn') || extractField(body, 'Nguon') || '',
      status: extractField(body, 'Trạng thái') || extractField(body, 'Trang thai') || '',
      keywords: extractField(body, 'Từ khóa') || extractField(body, 'Tu khoa') || '',
      body,
    });
  }
  return entries;
}

function extractField(body, label) {
  const re = new RegExp(`^\\s*-\\s*\\*\\*${escapeRegExp(label)}:\\*\\*\\s*(.*)$`, 'm');
  const m = body.match(re);
  if (!m) return '';
  // Lay ca cac dong tiep theo khong phai field moi (cau tra loi nhieu dong).
  let value = m[1];
  const rest = body.slice(m.index + m[0].length);
  const cont = rest.match(/^(?:\n(?!\s*-\s*\*\*)[^\n]*)*/);
  if (cont) value += cont[0].replace(/\n/g, ' ');
  return value.trim().replace(/\s+/g, ' ');
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Doc toan bo muc KB tu thu muc (chi file .md, bo qua README neu khong co muc). */
export function loadKbEntries(kbDir = resolveKbDir()) {
  if (!existsSync(kbDir)) return [];
  const entries = [];
  for (const name of readdirSync(kbDir).sort()) {
    if (!name.endsWith('.md')) continue;
    entries.push(...parseKbFile(join(kbDir, name), name));
  }
  return entries;
}

/**
 * Mot token query khop voi mot tap token van ban khi:
 * - khop nguyen token (vd. "thue", "gia"), hoac
 * - token query chua so (ma can nhu "2n", "3n", "08") va la tien to cua
 *   mot token van ban (vd. "2n" khop "2n2vs").
 * Khong dung khop chuoi con tu do cho tu thuong ("nhan" khong duoc khop
 * "nhanh", "tho" khong duoc khop "thoi") de tranh duong tinh gia.
 */
function tokenMatches(token, textTokens) {
  if (/\d/.test(token)) {
    return textTokens.some((t) => t === token || t.startsWith(token));
  }
  return textTokens.includes(token);
}

function scoreEntry(entry, queryTokens, normalizedQuery) {
  // Chi tim trong tieu de + cau hoi + tra loi + can cu + tu khoa.
  // Khong tim trong "Nguon" / "Trang thai" (mau nhu "tin nhan",
  // "CHUA XAC MINH" lap lai o moi muc, gay duong tinh gia).
  const searchable = `${entry.title} ${entry.question} ${entry.answer} ${entry.evidence || ''} ${entry.keywords}`;
  const titleTokens = tokenize(normalizeText(`${entry.id} ${entry.title}`));
  const kwTokens = tokenize(normalizeText(entry.keywords));
  const bodyTokens = tokenize(normalizeText(searchable));
  const bodyN = normalizeText(searchable);
  let score = 0;
  let matched = 0;
  for (const token of queryTokens) {
    const alternates = expandToken(token);
    const inTitle = alternates.some((a) => tokenMatches(a, titleTokens));
    const inKw = alternates.some((a) => tokenMatches(a, kwTokens));
    const inBody = alternates.some((a) => tokenMatches(a, bodyTokens));
    if (inTitle) { score += 3; matched += 1; }
    else if (inKw) { score += 2; matched += 1; }
    else if (inBody) { score += 1; matched += 1; }
  }
  // Thuong them khi ca cum query xuat hien nguyen ven.
  if (normalizedQuery.includes(' ') && bodyN.includes(normalizedQuery)) score += 5;
  return { score, matched };
}

/** Tu qua chung (vd. "bao nhieu" = bao nhieu) — bo khi loc token query. */
const STOPWORDS = new Set([
  'bao', 'nhieu', 'gi', 'co', 'khong', 'la', 'o', 'tai', 'cho', 'duoc',
  'nao', 'cua', 'va', 'voi', 'thi', 'mot', 'cac', 'nay', 'day', 'the',
]);

/**
 * Tim KB theo tu khoa. Ham thuan (chi doc file), test duoc truc tiep.
 * Tra ve { grounded, query, count, results } — grounded=false khi khong
 * muc nao khop (nghia la "chua co can cu", khong duoc tu bia dap an).
 */
export function searchKb(query, limit = DEFAULT_LIMIT, kbDir = resolveKbDir()) {
  if (!query || typeof query !== 'string' || !query.trim()) {
    throw new Error('can cau hoi tim kiem (query)');
  }
  const n = Math.min(Math.max(parseInt(limit, 10) || DEFAULT_LIMIT, 1), MAX_LIMIT);
  const normalizedQuery = normalizeText(query.trim());
  const rawTokens = tokenize(normalizedQuery);
  const queryTokens = rawTokens.filter((t) => !STOPWORDS.has(t));
  const tokens = queryTokens.length > 0 ? queryTokens : rawTokens;
  const entries = loadKbEntries(kbDir);
  const scored = [];
  for (const entry of entries) {
    const { score, matched } = scoreEntry(entry, tokens, normalizedQuery);
    // Yeu cau: khop it nhat 1 token (query 1 tu) hoac >= 2/3 so token
    // (query dai) — de query khong lien quan khong vo tinh khop lan.
    const need = tokens.length <= 1 ? 1 : Math.ceil((tokens.length * 2) / 3);
    if (matched >= need && score > 0) scored.push({ entry, score });
  }
  scored.sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
  const results = scored.slice(0, n).map(({ entry, score }) => ({
    id: entry.id,
    file: entry.file,
    title: entry.title,
    score,
    status: maskPii(entry.status),
    source: maskPii(entry.source),
    answer: maskPii(entry.answer),
    excerpt: maskPii(entry.body.replace(/\s+/g, ' ').slice(0, MAX_EXCERPT_CHARS)),
  }));
  return { grounded: results.length > 0, query: query.trim(), count: results.length, results };
}

export const KB_TOOLS = [
  {
    name: 'zalo_search_kb',
    description:
      'Tim trong KB Markdown BDS Ecopark theo tu khoa (khong phan biet dau / hoa-thuong). Chi doc file KB, khong goi mang. Tra co grounded: true neu co muc khop (kem dap an mau + nguon + trang thai xac minh), false neu khong muc nao khop — khi do phai tra loi "chua co can cu", khong tu bia dap an.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Cau hoi / tu khoa can tim trong KB, vd. "thue 2N", "Sky Forest", "gia mua".' },
        limit: { type: 'integer', minimum: 1, maximum: 10, default: 5, description: 'So muc toi da tra ve (mac dinh 5).' },
      },
      required: ['query'],
    },
  },
];

export async function handleKb(name, args = {}) {
  if (name !== 'zalo_search_kb') throw new Error(`tool kb khong ton tai: ${name}`);
  return searchKb(args.query, args.limit);
}
