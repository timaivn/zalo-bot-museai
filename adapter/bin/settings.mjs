/**
 * bin/settings.mjs — 3 toggle Auto AI chat + HITL + Gui file/anh (P3.9, dot 3;
 * send_file them 08/12/2026).
 *
 * Module DOC LAP, KHONG TU WIRING vao server.mjs / client.py — coordinator
 * se wiring sau (giong cach kb.mjs / interactions.mjs export TOOLS +
 * handle* de server.mjs import). Wiring can 3 cho cung ten:
 *   1. SETTINGS_TOOLS vao mang TOOLS (server.mjs),
 *   2. case 'zalo_get_settings' / 'zalo_set_settings' trong runTool goi
 *      handleSettings(name, args, { ownerUid: OWNER_UID }),
 *   3. ten tool vao ALLOWED_TOOLS (client.py).
 *
 * Luu tru: bang `settings` trong kho SQLite cua sidecar
 * (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at_ms INTEGER NOT NULL).
 * Bang duoc tao boi migration P3.9 (backup zalo.sqlite.bak-p39-20261111-085839),
 * seed mac dinh an toan theo ket qua P3.1 (NO-GO cho tu gui):
 *   auto_ai_chat = off, hitl = on.
 * send_file (08/12/2026): mac dinh off — cong tac bat/tat tinh nang gui
 * file/anh qua Zalo (zalo_send_file + zalo_media + zalo_make_file +
 * zalo_pdf). Dashboard artifact (dashboard-zalo-bot) bat/tat qua 2 tool
 * nay — duong ghi duy nhat; adapter doc lai moi lan gui (khong cache).
 * Ma tran toggle (plan 07-plan-dot-3.md §7/Q9):
 *   - Auto OFF (bat ke HITL)        -> soan nhap cho duyet.
 *   - Auto ON + HITL ON             -> bot tu soan nhap, cho duyet tung tin.
 *   - Auto ON + HITL OFF            -> bot tu gui luon (chi trong danh muc
 *     an toan Q10: chao hoi/xa giao, cam on/xac nhan, cau tra loi don gian
 *     co can cu trong KB; tien bac, hua hen, hen gap, suc khoe -> giu lai).
 *
 * Doc: qua queryStore (mode=ro) — guard/cron import getSetting dung chung.
 * Ghi: chi qua execStore (sqlite3 CLI + busy_timeout); chi 3 key
 * `auto_ai_chat` / `hitl` / `send_file`, chi 2 gia tri `on` / `off`. Moi thu
 * khac throw loi tieng Viet ro rang TRUOC KHI cham kho.
 *
 * set_settings DOI HANH VI BOT nen chi chu nhan duoc goi: handleSettings
 * doi ctx.ownerUid phai co gia tri — server.mjs phai truyen OWNER_UID cua
 * adapter (doc tu ZALO_ALLOWED_USERS trong .env cua sidecar), KHONG truyen
 * gia tri do client gui len. Neu ctx khong co ownerUid -> throw, khong ghi.
 * get_settings chi doc nen khong can kiem tra owner (nhu cac tool doc khac).
 */

import { queryStore, execStore, sqlStr } from './store.mjs';

export const SETTINGS_KEYS = ['auto_ai_chat', 'hitl', 'send_file'];
export const SETTINGS_VALUES = ['on', 'off'];

/** Mac dinh an toan (P3.1 NO-GO): Auto OFF + HITL ON + gui file/anh OFF. */
export const SETTINGS_DEFAULTS = Object.freeze({
  auto_ai_chat: 'off',
  hitl: 'on',
  send_file: 'off',
});

/** Ten hien thi tieng Viet cua tung toggle (dashboard dung chung). */
export const SETTINGS_LABELS = Object.freeze({
  auto_ai_chat: 'Auto AI chat',
  hitl: 'HITL',
  send_file: 'Gửi file/ảnh',
});

function validateKey(key) {
  const k = String(key || '').trim();
  if (!SETTINGS_KEYS.includes(k)) {
    throw new Error(
      `key cai dat khong hop le: "${k}" — chi nhan ${SETTINGS_KEYS.join(', ')}`,
    );
  }
  return k;
}

function validateValue(value) {
  const v = String(value || '').trim().toLowerCase();
  if (!SETTINGS_VALUES.includes(v)) {
    throw new Error(
      `gia tri cai dat khong hop le: "${String(value ?? '')}" — chi nhan on / off`,
    );
  }
  return v;
}

function validateSettingsObject(settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    throw new Error('can doi tuong settings, vd. { "auto_ai_chat": "on" }');
  }
  const entries = Object.entries(settings);
  if (entries.length === 0) {
    throw new Error('settings rong — can it nhat 1 key (auto_ai_chat, hitl hoac send_file)');
  }
  return entries.map(([k, v]) => [validateKey(k), validateValue(v)]);
}

/**
 * Doc 1 key tu bang settings (chi doc, qua queryStore mode=ro).
 * - Key chua co trong kho -> tra defaultValue neu caller truyen,
 *   neu khong thi tra SETTINGS_DEFAULTS[key].
 * - `query` la tham so noi bo de test (mac dinh queryStore); production
 *   khong truyen.
 */
export async function getSetting(key, defaultValue, { query = queryStore } = {}) {
  const k = validateKey(key);
  const rows = await query(
    `SELECT value FROM settings WHERE key = ${sqlStr(k)}`,
  );
  if (rows.length > 0 && rows[0] && typeof rows[0].value === 'string') {
    return rows[0].value;
  }
  if (defaultValue !== undefined) return String(defaultValue);
  return SETTINGS_DEFAULTS[k];
}

/** Doc toan bo settings: gia tri trong kho de len mac dinh. */
export async function getAllSettings({ query = queryStore } = {}) {
  const rows = await query('SELECT key, value, updated_at_ms FROM settings');
  const settings = { ...SETTINGS_DEFAULTS };
  const updatedAtMs = {};
  const stored = {};
  for (const row of rows || []) {
    if (!SETTINGS_KEYS.includes(row.key)) continue;
    settings[row.key] = row.value;
    updatedAtMs[row.key] = row.updated_at_ms ?? null;
    stored[row.key] = true;
  }
  for (const k of SETTINGS_KEYS) {
    if (!(k in stored)) stored[k] = false;
  }
  return { settings, updated_at_ms: updatedAtMs, stored };
}

/** Ghi 1 key (da validate). Chi goi sau khi kiem tra owner. */
async function setOneSetting(key, value) {
  const k = validateKey(key);
  const v = validateValue(value);
  const nowMs = Date.now();
  await execStore(
    `INSERT INTO settings(key, value, updated_at_ms) VALUES(${sqlStr(k)}, ${sqlStr(v)}, ${nowMs}) ` +
      `ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at_ms = excluded.updated_at_ms;`,
  );
  return { key: k, value: v, updated_at_ms: nowMs };
}

export const SETTINGS_TOOLS = [
  {
    name: 'zalo_get_settings',
    description:
      'Doc cai dat 3 toggle Auto AI chat + HITL + Gui file/anh (bang settings trong kho SQLite). Chi doc, khong doi gi. Khong truyen key thi tra ca 3 key; truyen key thi tra 1 key do. Key chua co trong kho thi tra gia tri mac dinh an toan (auto_ai_chat=off, hitl=on, send_file=off).',
    inputSchema: {
      type: 'object',
      properties: {
        key: {
          type: 'string',
          enum: ['auto_ai_chat', 'hitl', 'send_file'],
          description: 'Chi doc 1 key nay (bo trong de doc ca 3).',
        },
      },
    },
  },
  {
    name: 'zalo_set_settings',
    description:
      'Doi cai dat 3 toggle Auto AI chat + HITL + Gui file/anh (bang settings trong kho SQLite). Chi chu nhan duoc doi. Chi nhan key auto_ai_chat / hitl / send_file va gia tri on / off; key la hoac gia tri la bi tu choi. Mac dinh an toan: auto_ai_chat=off, hitl=on, send_file=off (Auto OFF = chi soan nhap cho duyet; Auto ON + HITL OFF moi tu gui, chi trong danh muc an toan; send_file OFF = moi tool gui file/anh deu bi chan).',
    inputSchema: {
      type: 'object',
      properties: {
        settings: {
          type: 'object',
          description: '1 hoac nhieu key can doi, vd. { "auto_ai_chat": "on" } hoac { "send_file": "on" }.',
          properties: {
            auto_ai_chat: { type: 'string', enum: ['on', 'off'] },
            hitl: { type: 'string', enum: ['on', 'off'] },
            send_file: { type: 'string', enum: ['on', 'off'] },
          },
          additionalProperties: false,
        },
      },
      required: ['settings'],
    },
  },
];

/**
 * Handler cho ca 2 tool settings.
 * - zalo_get_settings: chi doc, khong can owner.
 * - zalo_set_settings: DOI HANH VI BOT — bat buoc ctx.ownerUid phai co gia
 *   tri (OWNER_UID cua adapter do server.mjs truyen; khong lay tu args).
 *   Thieu ownerUid -> throw, khong ghi gi vao kho.
 */
export async function handleSettings(name, args = {}, ctx = {}) {
  if (name === 'zalo_get_settings') {
    if (args && args.key !== undefined && args.key !== null && String(args.key).trim() !== '') {
      const k = validateKey(args.key);
      const all = await getAllSettings();
      return {
        key: k,
        value: all.settings[k],
        updated_at_ms: all.updated_at_ms[k] ?? null,
        stored: all.stored[k],
        default: SETTINGS_DEFAULTS[k],
      };
    }
    const all = await getAllSettings();
    return {
      settings: all.settings,
      updated_at_ms: all.updated_at_ms,
      stored: all.stored,
      defaults: { ...SETTINGS_DEFAULTS },
    };
  }

  if (name === 'zalo_set_settings') {
    const ownerUid = ctx && ctx.ownerUid ? String(ctx.ownerUid).trim() : '';
    if (!ownerUid) {
      throw new Error(
        'chi chu nhan moi duoc doi cai dat (thieu UID chu nhan — server phai truyen OWNER_UID)',
      );
    }
    const entries = validateSettingsObject(args && args.settings);
    const updated = {};
    for (const [k, v] of entries) {
      const one = await setOneSetting(k, v);
      updated[one.key] = { value: one.value, updated_at_ms: one.updated_at_ms };
    }
    const all = await getAllSettings();
    return { updated, settings: all.settings };
  }

  throw new Error(`tool settings khong ton tai: ${name}`);
}
