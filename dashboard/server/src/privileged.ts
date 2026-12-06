// Privileged host handlers: the ONLY code in this artifact that talks to the
// local Zalo sidecar (http://127.0.0.1:3872) and reads its files on this VM.
//
// The sidecar bridge token lives in the sidecar repo's .env. It is read here,
// on the host, at call time, used only as an Authorization header towards the
// sidecar, and never returned to action code or the browser.

import { readFile } from "node:fs/promises";
import { definePrivilegedContracts, definePrivilegedHandlers, z } from "@hatch/space-sdk";

// Cấu hình đường dẫn — đặt bằng biến môi trường, KHÔNG ghi cứng đường dẫn máy.
// Xem .env.example ở gốc repo. Chưa đặt biến thì handler báo lỗi rõ ràng
// thay vì đọc nhầm thư mục khác.
//   ZALO_SIDECAR_DIR    : thư mục repo sidecar 2anh (chứa .env, logs/, data/zalo.sqlite)
//   ZALO_OPS_DIR        : thư mục chứa file vận hành (zalo-watchdog-health.log,
//                        telegram.json, insight-summary.json)
//   ZALO_ADAPTER_CLIENT : đường dẫn tới bin/client.py của adapter custom.zalo-sidecar
const REPO_DIR = process.env.ZALO_SIDECAR_DIR ?? "";
const ENV_PATH = `${REPO_DIR}/.env`;
const LOG_PATH = `${REPO_DIR}/logs/sidecar.log`;
const DB_PATH = `${REPO_DIR}/data/zalo.sqlite`;
const GOAL_HIDDEN_DIR = process.env.ZALO_OPS_DIR ?? "";
const WATCHDOG_LOG_PATH = `${GOAL_HIDDEN_DIR}/zalo-watchdog-health.log`;
const TELEGRAM_PATH = `${GOAL_HIDDEN_DIR}/telegram.json`;
const INSIGHT_SUMMARY_PATH = `${GOAL_HIDDEN_DIR}/insight-summary.json`;
const DEFAULT_PORT = 3872;

export const privileged = definePrivilegedContracts({
  sidecarCall: {
    request: z.object({
      method: z.enum(["GET", "POST"]),
      path: z.string().min(1).max(300),
      auth: z.boolean(),
      body: z.record(z.string(), z.unknown()).optional(),
    }),
    response: z.object({
      httpStatus: z.number(),
      json: z.unknown(),
    }),
    capabilities: ["network:loopback", "fs:read:sidecar-env"],
    timeoutMs: 30_000,
  },
  sidecarMeta: {
    request: z.object({}),
    response: z.object({
      dmPolicy: z.string(),
      groupReplyOnlyTagged: z.boolean(),
      allowedUserCount: z.number(),
      rateLimitNote: z.string(),
      ramFreeMb: z.number(),
      ramTotalMb: z.number(),
      port3872Listening: z.boolean(),
      port3873Listening: z.boolean(),
      logLines: z.array(z.string()),
    }),
    capabilities: ["network:loopback", "fs:read:sidecar-env", "fs:read:sidecar-log"],
    timeoutMs: 15_000,
  },
  insightsRead: {
    request: z.object({
      days: z.number().int().min(1).max(30),
    }),
    response: z.object({
      ok: z.boolean(),
      error: z.string().nullable(),
      totalMessages: z.number(),
      botCount: z.number(),
      botRatio: z.number(),
      topSenders: z.array(
        z.object({ name: z.string(), uid: z.string(), count: z.number() }),
      ),
      perDay: z.array(
        z.object({ date: z.string(), total: z.number(), bot: z.number() }),
      ),
      kinds: z.object({
        text: z.number(),
        photo: z.number(),
        video: z.number(),
        sticker: z.number(),
        voice: z.number(),
        link: z.number(),
        file: z.number(),
        poll: z.number(),
        other: z.number(),
      }),
      topThreads: z.array(
        z.object({ threadId: z.string(), threadType: z.number(), count: z.number() }),
      ),
      rangeStartMs: z.number(),
      rangeEndMs: z.number(),
    }),
    capabilities: ["fs:read:sidecar-db"],
    timeoutMs: 30_000,
  },
  trafficRead: {
    request: z.object({}),
    response: z.object({
      lastInboundAtMs: z.number().nullable(),
      lastOutboundAtMs: z.number().nullable(),
    }),
    capabilities: ["fs:read:sidecar-db"],
    timeoutMs: 15_000,
  },
  watchdogRead: {
    request: z.object({
      hours: z.number().int().min(1).max(168),
    }),
    response: z.object({
      points: z.array(
        z.object({
          tsMs: z.number(),
          ts: z.string(),
          event: z.string(),
          detail: z.string(),
        }),
      ),
    }),
    capabilities: ["fs:read:watchdog-log"],
    timeoutMs: 15_000,
  },
  updateCheck: {
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      error: z.string().nullable(),
      localHead: z.string().nullable(),
      remoteHead: z.string().nullable(),
      behindBy: z.number().nullable(),
      latestTags: z.array(z.string()),
      hasUpdate: z.boolean(),
    }),
    capabilities: ["exec:git-readonly"],
    timeoutMs: 60_000,
  },
  telegramStatus: {
    request: z.object({}),
    response: z.object({
      configured: z.boolean(),
      chatLinked: z.boolean(),
    }),
    capabilities: ["fs:read:telegram-config"],
    timeoutMs: 10_000,
  },
  insightSummaryRead: {
    request: z.object({}),
    response: z.object({
      available: z.boolean(),
      generatedAt: z.string().nullable(),
      topics: z.array(z.string()),
      mood: z.string().nullable(),
      openQuestions: z.array(z.string()),
    }),
    capabilities: ["fs:read:insight-summary"],
    timeoutMs: 10_000,
  },
  sidecarRestart: {
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      error: z.string().nullable(),
    }),
    capabilities: ["exec:systemctl-sidecar-restart"],
    timeoutMs: 60_000,
  },
  adapterCall: {
    // Gọi MỘT công cụ CHỈ ĐỌC của adapter Zalo (custom.zalo-sidecar) qua
    // đúng client.py của nó. Danh sách tool là enum cố định ở đây: không có
    // công cụ gửi nào (gửi tin vẫn đi đường /control/send cũ), không có
    // công cụ tạo file/gửi thoại đang tắt. client.py còn một lớp allowlist
    // nữa phía nó. Mỗi lần gọi spawn một phiên cầu nối mới rồi ngắt, đúng
    // như adapter được thiết kế (client.py tự đặt timeout 90 giây).
    request: z.object({
      tool: z.enum([
        "zalo_get_history",
        "zalo_get_history_range",
        "zalo_search_history",
        "zalo_find_user",
        "zalo_get_user_info",
        "zalo_find_user_by_name",
        "zalo_get_group_info",
        "zalo_search_stickers",
        "zalo_get_sticker_detail",
        "zalo_web_search",
        "zalo_web_read",
        "zalo_academic_search",
        "zalo_weather",
        "zalo_exchange_rate",
        "zalo_dictionary",
        "zalo_species",
        "zalo_get_settings",
      ]),
      args: z.record(z.string(), z.unknown()),
    }),
    response: z.object({
      ok: z.boolean(),
      error: z.string().nullable(),
      result: z.unknown(),
    }),
    capabilities: ["exec:zalo-adapter-client"],
    timeoutMs: 120_000,
  },
  setZaloSettings: {
    // GHI cài đặt 2 toggle Auto AI chat + HITL (P3.9) qua tool
    // `zalo_set_settings` của adapter — capability RIÊNG, tách khỏi
    // adapterCall chỉ-đọc ở trên. Dashboard KHÔNG BAO GIỜ ghi thẳng vào
    // bảng `settings` trong zalo.sqlite: đường ghi duy nhất là tool này,
    // và adapter tự kiểm tra UID chủ nhân (OWNER_UID do server.mjs của
    // adapter truyền, không lấy từ client).
    request: z.object({
      settings: z.object({
        auto_ai_chat: z.enum(["on", "off"]).optional(),
        hitl: z.enum(["on", "off"]).optional(),
      }),
    }),
    response: z.object({
      ok: z.boolean(),
      error: z.string().nullable(),
      updated: z.record(
        z.string(),
        z.object({ value: z.string(), updated_at_ms: z.number() }),
      ),
      settings: z
        .object({ auto_ai_chat: z.string(), hitl: z.string() })
        .nullable(),
    }),
    capabilities: ["exec:zalo-adapter-settings-write"],
    timeoutMs: 120_000,
  },
});

type EnvMap = Map<string, string>;

async function readEnv(): Promise<EnvMap> {
  const text = await readFile(ENV_PATH, "utf8");
  const map: EnvMap = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && m[1]) map.set(m[1], (m[2] ?? "").trim());
  }
  return map;
}

function sidecarPort(env: EnvMap): number {
  const n = Number(env.get("ZCA_PORT"));
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_PORT;
}

/** Strip anything that looks like a credential before text leaves the host. */
function scrub(line: string): string {
  return line
    .replace(/[A-Za-z0-9+/=_-]{48,}/g, "[đã che]")
    .replace(/(token|cookie|session|imei|secret)[=: ][^ ]+/gi, "$1=[đã che]");
}

async function tcpListening(port: number): Promise<boolean> {
  const net = await import("node:net");
  return new Promise((resolve) => {
    const sock = net.createConnection({ host: "127.0.0.1", port });
    const done = (v: boolean) => {
      sock.destroy();
      resolve(v);
    };
    sock.setTimeout(800);
    sock.once("connect", () => done(true));
    sock.once("timeout", () => done(false));
    sock.once("error", () => done(false));
  });
}

type Row = Record<string, unknown>;

interface StoreReader {
  all(sql: string, params: (string | number)[]): Row[];
  get(sql: string, params: (string | number)[]): Row | undefined;
  close(): void;
}

/**
 * Mở kho SQLite của sidecar ở chế độ CHỈ ĐỌC. Ưu tiên `node:sqlite` theo đặc
 * tả P7; nếu runtime của handler không có module đó thì lùi sang `bun:sqlite`
 * (cùng chế độ readonly). Import qua biến để TypeScript không đòi type của
 * module thử nghiệm.
 */
async function openStoreReadonly(): Promise<StoreReader> {
  const nodeSpec = "node:sqlite";
  try {
    const mod = (await import(nodeSpec)) as unknown as {
      DatabaseSync: new (
        path: string,
        opts?: { readOnly?: boolean },
      ) => {
        prepare: (sql: string) => {
          all: (...args: (string | number)[]) => unknown[];
          get: (...args: (string | number)[]) => unknown;
        };
        close: () => void;
      };
    };
    const db = new mod.DatabaseSync(DB_PATH, { readOnly: true });
    return {
      all: (sql, params) => db.prepare(sql).all(...params) as Row[],
      get: (sql, params) => db.prepare(sql).get(...params) as Row | undefined,
      close: () => db.close(),
    };
  } catch {
    const bunSpec = "bun:sqlite";
    const mod = (await import(bunSpec)) as unknown as {
      Database: new (
        path: string,
        opts?: { readonly?: boolean },
      ) => {
        query: (sql: string) => {
          all: (...args: (string | number)[]) => unknown[];
          get: (...args: (string | number)[]) => unknown;
        };
        close: () => void;
      };
    };
    const db = new mod.Database(DB_PATH, { readonly: true });
    return {
      all: (sql, params) => db.query(sql).all(...params) as Row[],
      get: (sql, params) => db.query(sql).get(...params) as Row | undefined,
      close: () => db.close(),
    };
  }
}

function rowNum(row: Row | undefined, key: string): number {
  const n = Number(row?.[key]);
  return Number.isFinite(n) ? n : 0;
}

/** Ngày Việt Nam (UTC+7) dạng YYYY-MM-DD của một mốc ms. */
function vnDay(ms: number): string {
  return new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
}

async function runGit(args: string[]): Promise<string> {
  const { execFile } = await import("node:child_process");
  return new Promise((resolve, reject) => {
    execFile(
      "git",
      args,
      { timeout: 25_000, maxBuffer: 1_048_576 },
      (err, stdout) => {
        if (err) reject(err);
        else resolve(String(stdout));
      },
    );
  });
}

function asStringList(v: unknown, cap: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    if (typeof item === "string" && item.trim()) out.push(item.trim());
    else if (typeof item === "object" && item !== null) {
      const o = item as Row;
      const t = o.title ?? o.name ?? o.topic ?? o.text;
      if (typeof t === "string" && t.trim()) out.push(t.trim());
    }
    if (out.length >= cap) break;
  }
  return out;
}

/**
 * Gọi MỘT công cụ của adapter Zalo qua client.py của nó — đường gọi dùng
 * chung cho adapterCall (chỉ đọc) và setZaloSettings (ghi cài đặt).
 * execFile python3 <adapter>/bin/client.py call-tool --name <tool>
 * --arguments-file <file tạm>. client.py spawn node server.mjs, server tự
 * đọc bridge token từ .env của repo sidecar trong tiến trình của nó —
 * token không qua hàm này, không vào args, không vào log. toolArgs chỉ
 * chứa tham số nghiệp vụ đã được action validate (threadId, từ khoá, URL
 * công khai, hoặc { settings } cho zalo_set_settings), ghi vào file tạm
 * trong /tmp và xoá ngay sau khi gọi xong.
 */
async function runAdapterTool(
  tool: string,
  toolArgs: Record<string, unknown>,
): Promise<{ ok: boolean; error: string | null; result: unknown }> {
  const { execFile } = await import("node:child_process");
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const CLIENT = process.env.ZALO_ADAPTER_CLIENT ?? "";
  let dir: string | null = null;
  try {
    dir = await mkdtemp(join(tmpdir(), "zalo-adapter-"));
    const argsFile = join(dir, "args.json");
    await writeFile(argsFile, JSON.stringify(toolArgs), "utf8");
    // Giữ nguyên proxy egress cho các API công khai (tra cứu cần ra
    // internet qua proxy của VM), nhưng ép loopback đi thẳng: cầu nối
    // 3873 và HTTP sidecar 3872 đều trên chính máy này.
    const noProxy = ["127.0.0.1", "localhost", process.env.NO_PROXY ?? "", process.env.no_proxy ?? ""]
      .filter(Boolean)
      .join(",");
    const env = { ...process.env, NO_PROXY: noProxy, no_proxy: noProxy };
    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(
        "python3",
        [CLIENT, "call-tool", "--name", tool, "--arguments-file", argsFile],
        { timeout: 100_000, maxBuffer: 8_388_608, env },
        (err, out, stderr) => {
          // client.py in JSON kết quả ra stdout cả khi tool trả isError
          // (thoát mã 1) — có stdout thì cứ đọc stdout, đừng vội kết luận
          // lỗi truyền tải.
          if (typeof out === "string" && out.trim()) resolve(out);
          else {
            const detail = String(stderr ?? "").trim().slice(0, 300);
            reject(new Error(detail || (err ? err.message : "adapter không trả kết quả")));
          }
        },
      );
    });
    const parsed = JSON.parse(stdout) as Row;
    const content = Array.isArray(parsed.content) ? parsed.content : [];
    const first = (
      typeof content[0] === "object" && content[0] !== null ? content[0] : {}
    ) as Row;
    const text = typeof first.text === "string" ? first.text : "";
    if (parsed.isError === true) {
      return {
        ok: false,
        error: scrub(text.replace(/^error:\s*/, "")).slice(0, 400) || "Công cụ adapter trả lỗi",
        result: null,
      };
    }
    let result: unknown = null;
    try {
      result = JSON.parse(text);
    } catch {
      result = { text };
    }
    return { ok: true, error: null, result };
  } catch (err) {
    return {
      ok: false,
      error: scrub(
        `Không gọi được công cụ adapter ${tool}: ${err instanceof Error ? err.message : String(err)}`,
      ).slice(0, 400),
      result: null,
    };
  } finally {
    if (dir) {
      try {
        await rm(dir, { recursive: true, force: true });
      } catch {
        /* dọn file tạm lỗi thì bỏ qua — thư mục trong /tmp, không chứa bí mật */
      }
    }
  }
}

export const privilegedHandlers = definePrivilegedHandlers(privileged, {
  async sidecarCall(args) {
    // Runtime của handler mang biến môi trường proxy egress; Bun áp proxy đó
    // cả cho 127.0.0.1 (không tôn trọng NO_PROXY) khiến kết nối loopback tới
    // sidecar bị proxy reset (ECONNRESET / socket hang up — đã gặp thật).
    // Sidecar chỉ nghe loopback trên chính máy này: xoá proxy trong tiến
    // trình handler (tiến trình ngắn hạn, chỉ phục vụ artifact này).
    for (const k of ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"]) {
      delete process.env[k];
    }
    const env = await readEnv();
    const port = sidecarPort(env);
    const headers: Record<string, string> = {};
    if (args.auth) {
      const token = env.get("ZALO_BRIDGE_TOKEN") ?? "";
      if (!token) {
        return {
          httpStatus: 0,
          json: { ok: false, error: "Sidecar chưa có bridge token trong .env" },
        };
      }
      headers.Authorization = `Bearer ${token}`;
    }
    let payload: string | undefined;
    if (args.body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(args.body);
    }
    // node:http trực tiếp, không dùng fetch: môi trường chạy handler có thể ép
    // fetch qua proxy khiến kết nối loopback bị reset (ECONNRESET đã gặp thật).
    try {
      const http = await import("node:http");
      const result = await new Promise<{ status: number; text: string }>((resolve, reject) => {
        const req = http.request(
          {
            host: "127.0.0.1",
            port,
            path: args.path,
            method: args.method,
            headers,
            timeout: 25_000,
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (c: Buffer) => chunks.push(c));
            res.on("end", () =>
              resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString("utf8") }),
            );
          },
        );
        req.on("timeout", () => req.destroy(new Error("quá thời gian chờ sidecar")));
        req.on("error", reject);
        if (payload) req.write(payload);
        req.end();
      });
      let json: unknown;
      try {
        json = JSON.parse(result.text);
      } catch {
        json = { ok: false, error: result.text.slice(0, 300) };
      }
      return { httpStatus: result.status, json };
    } catch (err) {
      return {
        httpStatus: 0,
        json: {
          ok: false,
          error: `Không gọi được sidecar ở cổng ${port}: ${err instanceof Error ? err.message : String(err)}`,
        },
      };
    }
  },

  async sidecarMeta() {
    const env = await readEnv();
    const os = await import("node:os");
    let logLines: string[] = [];
    try {
      const raw = await readFile(LOG_PATH, "utf8");
      logLines = raw
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .slice(-30)
        .map(scrub);
    } catch {
      logLines = [];
    }
    const allowed = (env.get("ZALO_ALLOWED_USERS") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean).length;
    const [p3872, p3873] = await Promise.all([tcpListening(3872), tcpListening(3873)]);
    return {
      dmPolicy: env.get("ZALO_DM_POLICY") || "owner-only",
      groupReplyOnlyTagged: (env.get("ZALO_GROUP_REPLY_ONLY_TAGGED") ?? "true") !== "false",
      allowedUserCount: allowed,
      rateLimitNote:
        "Chặn dồn tin: 6 tin trong 15 giây thì bot im 90 giây (chủ nhân được miễn) — theo dm-rules/rate-limiter của sidecar.",
      ramFreeMb: Math.round(os.freemem() / 1_048_576),
      ramTotalMb: Math.round(os.totalmem() / 1_048_576),
      port3872Listening: p3872,
      port3873Listening: p3873,
      logLines,
    };
  },

  async insightsRead(args) {
    const empty = {
      ok: false,
      error: null as string | null,
      totalMessages: 0,
      botCount: 0,
      botRatio: 0,
      topSenders: [] as { name: string; uid: string; count: number }[],
      perDay: [] as { date: string; total: number; bot: number }[],
      kinds: {
        text: 0,
        photo: 0,
        video: 0,
        sticker: 0,
        voice: 0,
        link: 0,
        file: 0,
        poll: 0,
        other: 0,
      },
      topThreads: [] as { threadId: string; threadType: number; count: number }[],
      rangeStartMs: 0,
      rangeEndMs: 0,
    };
    let store: StoreReader | null = null;
    try {
      const nowMs = Date.now();
      const since = nowMs - args.days * 86_400_000;
      store = await openStoreReadonly();
      const totals = store.get(
        "SELECT COUNT(*) AS total, COALESCE(SUM(is_self), 0) AS bot FROM messages WHERE timestamp_ms >= ?",
        [since],
      );
      const totalMessages = rowNum(totals, "total");
      const botCount = rowNum(totals, "bot");

      const dayRows = store.all(
        `SELECT strftime('%Y-%m-%d', timestamp_ms / 1000 + 25200, 'unixepoch') AS d,
                COUNT(*) AS total, COALESCE(SUM(is_self), 0) AS bot
         FROM messages WHERE timestamp_ms >= ? GROUP BY d`,
        [since],
      );
      const byDay = new Map(
        dayRows.map((r) => [String(r.d), { total: rowNum(r, "total"), bot: rowNum(r, "bot") }]),
      );
      const perDay: { date: string; total: number; bot: number }[] = [];
      for (let i = args.days - 1; i >= 0; i -= 1) {
        const date = vnDay(nowMs - i * 86_400_000);
        const r = byDay.get(date);
        perDay.push({ date, total: r?.total ?? 0, bot: r?.bot ?? 0 });
      }

      const topSenders = store
        .all(
          `SELECT sender_uid AS uid, COUNT(*) AS n,
                  (SELECT m2.sender_name FROM messages m2
                   WHERE m2.sender_uid = messages.sender_uid AND m2.sender_name <> ''
                   ORDER BY m2.timestamp_ms DESC LIMIT 1) AS name
           FROM messages
           WHERE timestamp_ms >= ? AND is_self = 0 AND sender_uid <> ''
           GROUP BY sender_uid ORDER BY n DESC LIMIT 10`,
          [since],
        )
        .map((r) => ({
          name: typeof r.name === "string" && r.name ? r.name : "Không rõ tên",
          uid: String(r.uid ?? ""),
          count: rowNum(r, "n"),
        }));

      const k = store.get(
        `SELECT
           SUM(CASE WHEN msg_type = 'webchat' THEN 1 ELSE 0 END) AS text,
           SUM(CASE WHEN msg_type = 'chat.photo' THEN 1 ELSE 0 END) AS photo,
           SUM(CASE WHEN msg_type = 'chat.video.msg' THEN 1 ELSE 0 END) AS video,
           SUM(CASE WHEN msg_type = 'chat.sticker' THEN 1 ELSE 0 END) AS sticker,
           SUM(CASE WHEN msg_type = 'chat.voice' THEN 1 ELSE 0 END) AS voice,
           SUM(CASE WHEN msg_type = 'chat.recommended' THEN 1 ELSE 0 END) AS link,
           SUM(CASE WHEN msg_type = 'share.file' THEN 1 ELSE 0 END) AS file,
           SUM(CASE WHEN msg_type = 'group.poll' THEN 1 ELSE 0 END) AS poll,
           COUNT(*) AS total
         FROM messages WHERE timestamp_ms >= ?`,
        [since],
      );
      const kinds = {
        text: rowNum(k, "text"),
        photo: rowNum(k, "photo"),
        video: rowNum(k, "video"),
        sticker: rowNum(k, "sticker"),
        voice: rowNum(k, "voice"),
        link: rowNum(k, "link"),
        file: rowNum(k, "file"),
        poll: rowNum(k, "poll"),
        other: 0,
      };
      kinds.other = Math.max(
        0,
        rowNum(k, "total") -
          (kinds.text + kinds.photo + kinds.video + kinds.sticker + kinds.voice + kinds.link + kinds.file + kinds.poll),
      );

      const topThreads = store
        .all(
          `SELECT thread_id AS tid, thread_type AS ttype, COUNT(*) AS n
           FROM messages WHERE timestamp_ms >= ?
           GROUP BY thread_id, thread_type ORDER BY n DESC LIMIT 5`,
          [since],
        )
        .map((r) => ({
          threadId: String(r.tid ?? ""),
          threadType: rowNum(r, "ttype"),
          count: rowNum(r, "n"),
        }));

      return {
        ...empty,
        ok: true,
        totalMessages,
        botCount,
        botRatio: totalMessages > 0 ? botCount / totalMessages : 0,
        topSenders,
        perDay,
        kinds,
        topThreads,
        rangeStartMs: since,
        rangeEndMs: nowMs,
      };
    } catch (err) {
      return {
        ...empty,
        error: `Không đọc được kho SQLite của sidecar: ${err instanceof Error ? err.message : String(err)}`,
      };
    } finally {
      try {
        store?.close();
      } catch {
        /* đóng kho lỗi thì bỏ qua — kết nối chỉ đọc, tiến trình ngắn hạn */
      }
    }
  },

  async trafficRead() {
    // /api/health của sidecar trả traffic.lastInboundAtMs/lastOutboundAtMs =
    // null dù kho đã có tin (đã kiểm chứng thật: health null, kho có >1.500
    // tin). Tính hai mốc này từ kho messages: tin đến = tin không phải của
    // chính tài khoản (is_self=0), tin đi = tin của chính tài khoản/bot
    // (is_self=1) — cùng quy ước is_self mà insightsRead dùng.
    const none = { lastInboundAtMs: null, lastOutboundAtMs: null };
    let store: StoreReader | null = null;
    try {
      store = await openStoreReadonly();
      const inbound = store.get(
        "SELECT MAX(timestamp_ms) AS m FROM messages WHERE is_self = 0",
        [],
      );
      const outbound = store.get(
        "SELECT MAX(timestamp_ms) AS m FROM messages WHERE is_self = 1",
        [],
      );
      const asMs = (row: Row | undefined): number | null => {
        const n = Number(row?.m);
        return Number.isFinite(n) && n > 0 ? n : null;
      };
      return { lastInboundAtMs: asMs(inbound), lastOutboundAtMs: asMs(outbound) };
    } catch {
      return none;
    } finally {
      try {
        store?.close();
      } catch {
        /* đóng kho lỗi thì bỏ qua — kết nối chỉ đọc, tiến trình ngắn hạn */
      }
    }
  },

  async watchdogRead(args) {
    let raw = "";
    try {
      raw = await readFile(WATCHDOG_LOG_PATH, "utf8");
    } catch {
      return { points: [] };
    }
    const cutoff = Date.now() - args.hours * 3600_000;
    const points: { tsMs: number; ts: string; event: string; detail: string }[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const t = line.trim();
      if (!t) continue;
      try {
        const o = JSON.parse(t) as Row;
        const ts = typeof o.ts === "string" ? o.ts : "";
        const tsMs = Date.parse(ts);
        if (!Number.isFinite(tsMs) || tsMs < cutoff) continue;
        points.push({
          tsMs,
          ts,
          event: typeof o.event === "string" ? o.event : "unknown",
          detail: scrub(typeof o.detail === "string" ? o.detail : "").slice(0, 300),
        });
      } catch {
        /* dòng log hỏng — bỏ qua, không bịa */
      }
    }
    return { points: points.slice(-500) };
  },

  async updateCheck() {
    // Đúng 3 lệnh cố định theo đặc tả P7 — không nhận đầu vào từ người dùng,
    // không fetch/checkout: chỉ báo, không tự cập nhật.
    try {
      const [localOut, remoteOut, tagsOut] = await Promise.all([
        runGit(["-C", REPO_DIR, "rev-parse", "HEAD"]),
        runGit(["-C", REPO_DIR, "ls-remote", "origin", "HEAD"]),
        runGit(["-C", REPO_DIR, "tag", "--sort=-v:refname"]),
      ]);
      const localHead = localOut.trim().split(/\s+/)[0] || null;
      const remoteHead = remoteOut.trim().split(/\s+/)[0] || null;
      const latestTags = tagsOut
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5);
      const hasUpdate = localHead !== null && remoteHead !== null && localHead !== remoteHead;
      return {
        ok: true,
        error: null,
        localHead,
        remoteHead,
        // Không fetch nên chỉ biết chắc "chênh 0" khi hai HEAD bằng nhau;
        // khác nhau thì để null thay vì đoán số commit.
        behindBy: localHead !== null && remoteHead !== null && localHead === remoteHead ? 0 : null,
        latestTags,
        hasUpdate,
      };
    } catch (err) {
      return {
        ok: false,
        error: `Không kiểm tra được bản mới bằng git: ${err instanceof Error ? err.message : String(err)}`,
        localHead: null,
        remoteHead: null,
        behindBy: null,
        latestTags: [],
        hasUpdate: false,
      };
    }
  },

  async telegramStatus() {
    // Chỉ trả hai cờ — không bao giờ trả token hay chat ID ra ngoài.
    try {
      const parsed = JSON.parse(await readFile(TELEGRAM_PATH, "utf8")) as Row;
      const token = parsed.bot_token;
      const chat = parsed.chat_id;
      return {
        configured: typeof token === "string" && token.trim().length > 0,
        chatLinked:
          (typeof chat === "string" && chat.trim().length > 0) ||
          (typeof chat === "number" && Number.isFinite(chat)),
      };
    } catch {
      return { configured: false, chatLinked: false };
    }
  },

  async sidecarRestart() {
    // Đúng MỘT lệnh cố định, không nhận đầu vào: cùng lệnh watchdog dùng khi
    // sidecar dừng (systemd unit zalo-sidecar, Restart=always). systemctl
    // restart trả về khi tiến trình mới đã khởi động; listener Zalo nối lại
    // sau đó ít giây — trạng thái thật đọc lại qua /api/health ở lần poll kế.
    const { execFile } = await import("node:child_process");
    try {
      await new Promise<void>((resolve, reject) => {
        execFile(
          "sudo",
          ["-n", "systemctl", "restart", process.env.ZALO_SIDECAR_SERVICE ?? "zalo-sidecar"],
          { timeout: 45_000, maxBuffer: 262_144 },
          (err, _stdout, stderr) => {
            if (err) {
              const detail = String(stderr ?? "").trim();
              reject(new Error(detail ? `${err.message} — ${detail}` : err.message));
            } else resolve();
          },
        );
      });
      return { ok: true, error: null };
    } catch (err) {
      return {
        ok: false,
        error: `Không khởi động lại được sidecar bằng systemctl: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  },

  async adapterCall(args) {
    // Chỉ đọc: enum tool của contract adapterCall cố ý chỉ chứa công cụ
    // đọc — việc ghi cài đặt đi đường setZaloSettings riêng bên dưới.
    return runAdapterTool(args.tool, args.args);
  },

  async setZaloSettings(args) {
    // Ghi 2 toggle qua tool zalo_set_settings của adapter (KHÔNG ghi thẳng
    // SQLite). Adapter tự kiểm tra UID chủ nhân trong tiến trình của nó;
    // ở đây chỉ chuyển { settings } đã được action validate (chỉ 2 key,
    // chỉ giá trị on/off) và chuẩn hoá kết quả trả về.
    const r = await runAdapterTool("zalo_set_settings", { settings: args.settings });
    if (!r.ok) return { ok: false, error: r.error, updated: {}, settings: null };
    const o = (typeof r.result === "object" && r.result !== null ? r.result : {}) as Row;
    const updRaw = (typeof o.updated === "object" && o.updated !== null ? o.updated : {}) as Record<string, unknown>;
    const updated: Record<string, { value: string; updated_at_ms: number }> = {};
    for (const [k, v] of Object.entries(updRaw)) {
      const e = (typeof v === "object" && v !== null ? v : {}) as Row;
      if (typeof e.value === "string") {
        updated[k] = {
          value: e.value,
          updated_at_ms: typeof e.updated_at_ms === "number" ? e.updated_at_ms : 0,
        };
      }
    }
    const s = (typeof o.settings === "object" && o.settings !== null ? o.settings : {}) as Row;
    const settings =
      typeof s.auto_ai_chat === "string" && typeof s.hitl === "string"
        ? { auto_ai_chat: s.auto_ai_chat, hitl: s.hitl }
        : null;
    return { ok: true, error: null, updated, settings };
  },

  async insightSummaryRead() {
    const none = {
      available: false,
      generatedAt: null as string | null,
      topics: [] as string[],
      mood: null as string | null,
      openQuestions: [] as string[],
    };
    try {
      const parsed = JSON.parse(await readFile(INSIGHT_SUMMARY_PATH, "utf8")) as Row;
      const generatedRaw = parsed.generated_at ?? parsed.generatedAt;
      return {
        available: true,
        generatedAt: typeof generatedRaw === "string" ? generatedRaw : null,
        topics: asStringList(parsed.topics, 6),
        mood: typeof parsed.mood === "string" ? parsed.mood : null,
        openQuestions: asStringList(parsed.open_questions ?? parsed.openQuestions, 5),
      };
    } catch {
      return none;
    }
  },
});
