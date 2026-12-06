// Actions for Dashboard Zalo Bot.
//
// Every action is a thin, typed proxy over the local Zalo sidecar. The
// browser never talks to the sidecar directly and never sees the bridge
// token: all sidecar calls go through the privileged host handler
// (server/src/privileged.ts), which reads the token from the sidecar's .env
// on this VM at call time.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { privileged } from "@space/privileged";

const PRIV = [privileged.sidecarCall, privileged.sidecarMeta];

const accountSchema = z
  .object({
    user_id: z.string().optional(),
    userId: z.string().optional(),
    display_name: z.string().optional(),
    displayName: z.string().optional(),
  })
  .catchall(z.unknown())
  .nullable();

const healthSchema = z.object({
  status: z.string(),
  uptimeMs: z.number(),
  zalo: z.object({
    status: z.string(),
    userId: z.string().nullable(),
    displayName: z.string().nullable(),
    needsRelogin: z.boolean(),
  }),
  bridgeClients: z.number(),
  database: z.object({
    ready: z.boolean(),
    sizeBytes: z.number(),
    messageCount: z.number(),
    auditCount: z.number(),
  }),
  lastInboundAtMs: z.number().nullable(),
  lastOutboundAtMs: z.number().nullable(),
  lastError: z.string().nullable(),
  ownerConfigured: z.boolean(),
});

const overviewResponse = z.object({
  reachable: z.boolean(),
  sidecarStatus: z.string(),
  account: accountSchema,
  hermesAttached: z.boolean(),
  mode: z.string(),
  health: healthSchema.nullable(),
  config: z.object({
    dmPolicy: z.string(),
    groupReplyOnlyTagged: z.boolean(),
    allowedUserCount: z.number(),
    rateLimitNote: z.string(),
  }),
  host: z.object({
    ramFreeMb: z.number(),
    ramTotalMb: z.number(),
    port3872Listening: z.boolean(),
    port3873Listening: z.boolean(),
  }),
  logLines: z.array(z.string()),
  error: z.string().nullable(),
});

const qrResponse = z.object({
  status: z.string(),
  image: z.string().nullable(),
  account: accountSchema,
  error: z.string().nullable(),
});

const okResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
});

const listResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  // Lỗi TỪNG PHẦN: một lệnh lỗi không giấu các phần đã lấy được — mỗi khoá
  // mang lỗi của đúng phần đó, null khi phần đó lấy thành công.
  errors: z.object({
    groups: z.string().nullable(),
    friends: z.string().nullable(),
    requests: z.string().nullable(),
    pinned: z.string().nullable(),
  }),
  groups: z.array(z.object({ id: z.string(), name: z.string(), members: z.number() })),
  friends: z.array(z.object({ uid: z.string(), name: z.string(), zaloName: z.string() })),
  requests: z.array(
    z.object({
      uid: z.string(),
      name: z.string(),
      message: z.string(),
      at: z.number().nullable(),
    }),
  ),
  pinned: z.array(z.string()),
  // Tên đã tra cứu cho các hội thoại ghim KHÔNG có trong danh sách bạn bè /
  // nhóm (khoá = chuỗi ghim gốc "loại:id"). Ví dụ hội thoại "My Documents"
  // của Zalo không nằm trong bạn bè nên trước đây hiện mã số thô.
  pinnedNames: z.record(z.string(), z.string()),
});

const pinnedResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  pinned: z.array(z.string()),
  pinnedNames: z.record(z.string(), z.string()),
});

const membersResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  total: z.number(),
  creatorId: z.string(),
  adminIds: z.array(z.string()),
  members: z.array(z.object({ id: z.string(), displayName: z.string() })),
});

const insightsResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  days: z.number(),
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
});

const healthHistoryResponse = z.object({
  hours: z.number(),
  points: z.array(
    z.object({
      tsMs: z.number(),
      ts: z.string(),
      event: z.string(),
      detail: z.string(),
    }),
  ),
  current: z
    .object({
      reachable: z.boolean(),
      status: z.string(),
      zaloStatus: z.string(),
      needsRelogin: z.boolean(),
      uptimeMs: z.number(),
    })
    .nullable(),
});

const updateCheckResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  localHead: z.string().nullable(),
  remoteHead: z.string().nullable(),
  behindBy: z.number().nullable(),
  latestTags: z.array(z.string()),
  hasUpdate: z.boolean(),
});

const telegramStatusResponse = z.object({
  configured: z.boolean(),
  chatLinked: z.boolean(),
});

const insightSummaryResponse = z.object({
  available: z.boolean(),
  generatedAt: z.string().nullable(),
  topics: z.array(z.string()),
  mood: z.string().nullable(),
  openQuestions: z.array(z.string()),
});

// ---- Đợt 2: 16 công cụ adapter chỉ đọc (qua privileged adapterCall) ----
// Hình dạng dữ liệu gốc đã kiểm chứng bằng lần gọi thật qua client.py của
// adapter ngày 09/11/2026 (xem DATA-PLAN.md mục đợt 2).

const threadMessageSchema = z.object({
  msgId: z.string().nullable(),
  cliMsgId: z.string().nullable(),
  senderUid: z.string(),
  senderName: z.string(),
  text: z.string(),
  msgType: z.string(),
  ts: z.number(),
  isSelf: z.boolean(),
});

const threadArg = {
  threadId: z.string().regex(/^\d+$/),
  threadType: z.union([z.literal(0), z.literal(1)]),
};

const historyResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  count: z.number(),
  messages: z.array(threadMessageSchema),
  backfillStatus: z.string().nullable(),
});

const historyRangeResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  count: z.number(),
  messages: z.array(threadMessageSchema),
  nextCursor: z.string().nullable(),
});

const historySearchResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  count: z.number(),
  messages: z.array(threadMessageSchema),
  scanned: z.number(),
  truncated: z.boolean(),
});

// Hồ sơ người dùng đã RÚT GỌN: chỉ các trường hiển thị an toàn (tên, username,
// trạng thái, giới tính, có phải bạn bè). Số điện thoại, ngày sinh và URL ảnh
// đại diện (link ký, hết hạn) của kết quả gốc KHÔNG đưa ra client.
const userProfileSchema = z.object({
  uid: z.string(),
  displayName: z.string(),
  zaloName: z.string(),
  username: z.string().nullable(),
  status: z.string().nullable(),
  gender: z.number().nullable(),
  isFriend: z.boolean().nullable(),
});

const profileResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  profile: userProfileSchema.nullable(),
});

const findFriendResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  totalFriends: z.number(),
  matchedTotal: z.number(),
  matches: z.array(
    z.object({
      uid: z.string(),
      name: z.string(),
      zaloName: z.string(),
      matched: z.string(),
    }),
  ),
});

const groupInfoLiveResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  group: z
    .object({
      groupId: z.string(),
      name: z.string(),
      desc: z.string(),
      creatorId: z.string(),
      totalMember: z.number(),
      maxMember: z.number(),
      createdTime: z.number().nullable(),
      memberIds: z.array(z.string()),
      adminIds: z.array(z.string()),
      settings: z.object({
        joinAppr: z.boolean(),
        enableMsgHistory: z.boolean(),
        lockSendMsg: z.boolean(),
        lockCreatePoll: z.boolean(),
      }),
    })
    .nullable(),
});

const stickerSearchResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  stickers: z.array(
    z.object({ stickerId: z.number(), cateId: z.number(), type: z.number() }),
  ),
});

const stickerDetailResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  detail: z
    .object({
      id: z.number(),
      cateId: z.number(),
      type: z.number(),
      stickerUrl: z.string().nullable(),
      stickerSpriteUrl: z.string().nullable(),
      stickerWebpUrl: z.string().nullable(),
      totalFrames: z.number(),
      duration: z.number(),
    })
    .nullable(),
});

const webSearchResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  source: z.string().nullable(),
  note: z.string().nullable(),
  results: z.array(
    z.object({ title: z.string(), url: z.string(), snippet: z.string() }),
  ),
});

const webReadResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  pages: z.array(
    z.object({
      url: z.string(),
      text: z.string().nullable(),
      truncated: z.boolean(),
      error: z.string().nullable(),
    }),
  ),
});

const academicResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  mode: z.string(),
  source: z.string().nullable(),
  results: z.array(
    z.object({
      title: z.string(),
      authors: z.array(z.string()),
      venue: z.string(),
      year: z.string(),
      doi: z.string().nullable(),
      url: z.string().nullable(),
      abstract: z.string().nullable(),
      citedBy: z.number().nullable(),
      pdf: z.string().nullable(),
    }),
  ),
  citation: z.string().nullable(),
  links: z.array(
    z.object({ url: z.string(), isPdf: z.boolean(), host: z.string() }),
  ),
  openAccess: z.string().nullable(),
  fulltext: z
    .object({
      pmcid: z.string(),
      title: z.string().nullable(),
      url: z.string().nullable(),
      text: z.string(),
      truncated: z.boolean(),
    })
    .nullable(),
  journals: z.array(z.record(z.string(), z.unknown())),
});

const weatherResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  place: z.string().nullable(),
  now: z
    .object({
      time: z.string(),
      sky: z.string(),
      tempC: z.number().nullable(),
      feelsLikeC: z.number().nullable(),
      humidityPct: z.number().nullable(),
      rainMm: z.number().nullable(),
      windKmh: z.number().nullable(),
    })
    .nullable(),
  forecast: z.array(
    z.object({
      date: z.string(),
      sky: z.string(),
      minC: z.number().nullable(),
      maxC: z.number().nullable(),
      rainChancePct: z.number().nullable(),
      rainMm: z.number().nullable(),
      uvMax: z.number().nullable(),
    }),
  ),
  source: z.string().nullable(),
});

const exchangeResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  base: z.string(),
  target: z.string(),
  amount: z.number(),
  rate: z.number().nullable(),
  result: z.number().nullable(),
  date: z.string().nullable(),
  source: z.string().nullable(),
});

const dictionaryResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  word: z.string(),
  lang: z.string(),
  phonetic: z.array(z.string()),
  audio: z.string().nullable(),
  meanings: z.array(
    z.object({
      partOfSpeech: z.string(),
      definitions: z.array(
        z.object({ definition: z.string(), example: z.string().nullable() }),
      ),
      synonyms: z.array(z.string()),
      antonyms: z.array(z.string()),
    }),
  ),
  url: z.string().nullable(),
  source: z.string().nullable(),
});

// ---- P3.9: 2 toggle Auto AI chat + HITL (đọc/ghi qua tool adapter) ----
// Mặc định an toàn theo kết quả đo P3.1 (NO-GO cho tự gửi): Auto OFF,
// HITL ON. Giá trị lạ từ adapter (khác "on"/"off") thì lùi về mặc định này
// thay vì hiện toggle sai.
const onOffSchema = z.enum(["on", "off"]);

const zaloSettingsResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  settings: z.object({ auto_ai_chat: onOffSchema, hitl: onOffSchema }),
  updatedAtMs: z.object({
    auto_ai_chat: z.number().nullable(),
    hitl: z.number().nullable(),
  }),
  stored: z.object({ auto_ai_chat: z.boolean(), hitl: z.boolean() }),
  defaults: z.object({ auto_ai_chat: onOffSchema, hitl: onOffSchema }),
});

const setZaloSettingsResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  updated: z.array(
    z.object({
      key: z.enum(["auto_ai_chat", "hitl"]),
      value: onOffSchema,
      updatedAtMs: z.number(),
    }),
  ),
  settings: z
    .object({ auto_ai_chat: onOffSchema, hitl: onOffSchema })
    .nullable(),
});

function normOnOff(v: unknown, fallback: "on" | "off"): "on" | "off" {
  return v === "on" || v === "off" ? v : fallback;
}

const speciesResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  scientificName: z.string().nullable(),
  commonName: z.string().nullable(),
  rank: z.string().nullable(),
  observations: z.number().nullable(),
  extinct: z.boolean().nullable(),
  photo: z.string().nullable(),
  photoCredit: z.string().nullable(),
  wikipedia: z.string().nullable(),
  url: z.string().nullable(),
  otherMatches: z.array(z.string()),
  classification: z.record(z.string(), z.string()),
  gbif: z.string().nullable(),
  source: z.string().nullable(),
});

type CallResult = { httpStatus: number; json: unknown };

async function call(
  ctx: Ctx,
  method: "GET" | "POST",
  path: string,
  auth: boolean,
  body?: Record<string, unknown>,
): Promise<CallResult> {
  return ctx.executePrivileged(privileged.sidecarCall, { method, path, auth, body });
}

function asRecord(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
}

function str(v: unknown): string {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Tra tên thật cho các hội thoại ghim qua /control/chat-info, chạy SONG SONG
 * (Promise.all) — trước đây vòng lặp chạy nối tiếp từng mục nên một mục chậm
 * là cả danh sách ghim kẹt ở trạng thái đang tải. Tối đa 10 mục; lỗi từng
 * mục thì bỏ qua mục đó. Khoá trả về = chuỗi ghim gốc "loại:id".
 */
async function lookupPinnedNames(
  ctx: Ctx,
  items: { raw: string; t: string; id: string }[],
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(
    items.slice(0, 10).map(async ({ raw, t, id }) => {
      const threadType = t === "1" ? 1 : 0;
      const res = await call(
        ctx,
        "GET",
        `/control/chat-info?threadId=${encodeURIComponent(id)}&threadType=${threadType}`,
        true,
      );
      const j = asRecord(res.json);
      const name = str(asRecord(j.info).name);
      if (res.httpStatus === 200 && j.ok === true && name) out[raw] = name;
    }),
  );
  return out;
}

function errorOf(json: unknown, httpStatus: number): string {
  const rec = asRecord(json);
  if (typeof rec.error === "string" && rec.error) return rec.error;
  return httpStatus === 0 ? "Sidecar không phản hồi" : `Sidecar trả lỗi HTTP ${httpStatus}`;
}

// ---- Chuẩn hoá kết quả adapter (đợt 2) ----

type AdapterTool =
  | "zalo_get_history"
  | "zalo_get_history_range"
  | "zalo_search_history"
  | "zalo_find_user"
  | "zalo_get_user_info"
  | "zalo_find_user_by_name"
  | "zalo_get_group_info"
  | "zalo_search_stickers"
  | "zalo_get_sticker_detail"
  | "zalo_web_search"
  | "zalo_web_read"
  | "zalo_academic_search"
  | "zalo_weather"
  | "zalo_exchange_rate"
  | "zalo_dictionary"
  | "zalo_species"
  | "zalo_get_settings";

async function adapter(
  ctx: Ctx,
  tool: AdapterTool,
  args: Record<string, unknown>,
): Promise<{ ok: boolean; error: string | null; result: unknown }> {
  return ctx.executePrivileged(privileged.adapterCall, { tool, args });
}

function numOrNull(v: unknown): number | null {
  const n = Number(v);
  return v == null || !Number.isFinite(n) ? null : n;
}

function strOrNull(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

function strList(v: unknown, cap: number): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === "string")
    .slice(0, cap);
}

type ThreadMessage = z.infer<typeof threadMessageSchema>;

function normMsg(x: unknown): ThreadMessage {
  const o = asRecord(x);
  return {
    msgId: strOrNull(o.msgId),
    cliMsgId: strOrNull(o.cliMsgId),
    senderUid: str(o.senderUid),
    senderName: str(o.senderName),
    text: str(o.text),
    msgType: str(o.msgType),
    ts: num(o.ts),
    isSelf: o.isSelf === true,
  };
}

function normMsgs(v: unknown): ThreadMessage[] {
  return Array.isArray(v) ? v.map(normMsg) : [];
}

type UserProfile = z.infer<typeof userProfileSchema>;

// Hai hình dạng gốc khác nhau: findUser trả {uid, display_name, zalo_name},
// getUserInfo trả hồ sơ {userId, displayName, zaloName, username, isFr}.
// Chỉ lấy trường hiển thị an toàn — bỏ phoneNumber, dob, avatar (link ký).
function normProfile(raw: unknown): UserProfile | null {
  const o = asRecord(raw);
  const uid = str(o.userId ?? o.uid);
  if (!uid) return null;
  return {
    uid,
    displayName: str(o.displayName ?? o.display_name),
    zaloName: str(o.zaloName ?? o.zalo_name),
    username: strOrNull(o.username),
    status: strOrNull(o.status),
    gender: numOrNull(o.gender),
    isFriend: typeof o.isFr === "number" ? o.isFr === 1 : null,
  };
}

/** Chỉ nhận URL http/https công cộng (chặn localhost/IP nội bộ như adapter). */
function isPublicHttpUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  const host = u.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const a = Number(v4[1]);
    const b = Number(v4[2]);
    if (a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)) return false;
  }
  if (host === "::1" || host.startsWith("fe80:") || host.startsWith("fd") || host.startsWith("fc")) return false;
  return true;
}

export const Actions = {
  getOverview: defineAction({
    description: "Đọc trạng thái thật của sidecar Zalo: đăng nhập, sức khoẻ, cấu hình bảo vệ, log và tài nguyên máy.",
    request: z.object({}),
    response: overviewResponse,
    privileged: [...PRIV, privileged.trafficRead],
    async handler(ctx): Promise<z.infer<typeof overviewResponse>> {
      const [statusRes, healthRes, meta, traffic] = await Promise.all([
        call(ctx, "GET", "/api/status", false),
        call(ctx, "GET", "/api/health", false),
        ctx.executePrivileged(privileged.sidecarMeta, {}),
        ctx.executePrivileged(privileged.trafficRead, {}),
      ]);
      const reachable = statusRes.httpStatus === 200;
      const s = asRecord(statusRes.json);
      const h = asRecord(healthRes.json);
      const hz = asRecord(h.zalo);
      const hb = asRecord(h.bridge);
      const hd = asRecord(h.database);
      const ht = asRecord(h.traffic);
      const ha = asRecord(h.authorization);
      const health: z.infer<typeof healthSchema> | null =
        healthRes.httpStatus === 200
          ? {
              status: str(h.status) || "unknown",
              uptimeMs: num(h.uptimeMs),
              zalo: {
                status: str(hz.status),
                userId: typeof hz.userId === "string" ? hz.userId : null,
                displayName: typeof hz.displayName === "string" ? hz.displayName : null,
                needsRelogin: hz.needsRelogin === true,
              },
              bridgeClients: num(hb.attachedClients),
              database: {
                ready: hd.ready === true,
                sizeBytes: num(hd.databaseSizeBytes),
                messageCount: num(hd.messageCount),
                auditCount: num(hd.auditCount),
              },
              // Sidecar /api/health đang trả hai mốc traffic = null dù kho
              // đã có tin — khi đó dùng mốc tính từ kho SQLite (trafficRead).
              lastInboundAtMs:
                typeof ht.lastInboundAtMs === "number"
                  ? ht.lastInboundAtMs
                  : traffic.lastInboundAtMs,
              lastOutboundAtMs:
                typeof ht.lastOutboundAtMs === "number"
                  ? ht.lastOutboundAtMs
                  : traffic.lastOutboundAtMs,
              lastError: typeof h.lastError === "string" ? h.lastError : null,
              ownerConfigured: ha.ownerConfigured === true,
            }
          : null;
      return {
        reachable,
        sidecarStatus: reachable ? str(s.status) || "unknown" : "unreachable",
        account: reachable
          ? (overviewResponse.shape.account.parse(s.user ?? null) as z.infer<typeof accountSchema>)
          : null,
        hermesAttached: s.hermesAttached === true,
        mode: str(s.mode),
        health,
        config: {
          dmPolicy: meta.dmPolicy,
          groupReplyOnlyTagged: meta.groupReplyOnlyTagged,
          allowedUserCount: meta.allowedUserCount,
          rateLimitNote: meta.rateLimitNote,
        },
        host: {
          ramFreeMb: meta.ramFreeMb,
          ramTotalMb: meta.ramTotalMb,
          port3872Listening: meta.port3872Listening,
          port3873Listening: meta.port3873Listening,
        },
        logLines: meta.logLines,
        error: reachable ? null : errorOf(statusRes.json, statusRes.httpStatus),
      };
    },
  }),

  getQrState: defineAction({
    description: "Đọc trạng thái phiên đăng nhập QR hiện tại của sidecar (chờ quét, đã quét, đã đăng nhập) kèm ảnh QR nếu có.",
    request: z.object({}),
    response: qrResponse,
    privileged: PRIV,
    async handler(ctx): Promise<z.infer<typeof qrResponse>> {
      const res = await call(ctx, "GET", "/control/qr", true);
      const j = asRecord(res.json);
      if (res.httpStatus !== 200 || j.ok !== true) {
        return {
          status: "error",
          image: null,
          account: null,
          error: errorOf(res.json, res.httpStatus),
        };
      }
      return {
        status: str(j.status) || "idle",
        image: typeof j.image === "string" ? j.image : null,
        account: qrResponse.shape.account.parse(j.user ?? null) as z.infer<typeof accountSchema>,
        error: null,
      };
    },
  }),

  startQrLogin: defineAction({
    description: "Bắt đầu một phiên đăng nhập Zalo bằng QR trên sidecar; ảnh QR lấy qua getQrState.",
    request: z.object({}),
    response: okResponse,
    privileged: PRIV,
    async handler(ctx): Promise<z.infer<typeof okResponse>> {
      const res = await call(ctx, "POST", "/control/qr/start", true, {});
      const j = asRecord(res.json);
      const ok = res.httpStatus === 200 && j.ok === true;
      return { ok, error: ok ? null : errorOf(res.json, res.httpStatus) };
    },
  }),

  logout: defineAction({
    description: "Đăng xuất tài khoản Zalo khỏi sidecar (xoá phiên đăng nhập phía sidecar).",
    request: z.object({}),
    response: okResponse,
    privileged: PRIV,
    async handler(ctx): Promise<z.infer<typeof okResponse>> {
      const res = await call(ctx, "POST", "/control/logout", true, {});
      const j = asRecord(res.json);
      const ok = res.httpStatus === 200 && j.ok === true;
      if (ok) ctx.invalidateQueries();
      return { ok, error: ok ? null : errorOf(res.json, res.httpStatus) };
    },
  }),

  listDirectory: defineAction({
    description: "Liệt kê nhóm, bạn bè, lời mời kết bạn và hội thoại đã ghim từ sidecar Zalo.",
    request: z.object({}),
    response: listResponse,
    privileged: PRIV,
    async handler(ctx): Promise<z.infer<typeof listResponse>> {
      const [g, f, r, p] = await Promise.all([
        call(ctx, "GET", "/control/groups", true),
        call(ctx, "GET", "/control/friends", true),
        call(ctx, "GET", "/control/friend-requests", true),
        call(ctx, "GET", "/control/pinned-threads", true),
      ]);
      const partError = (x: CallResult): string | null =>
        x.httpStatus !== 200 || asRecord(x.json).ok !== true
          ? errorOf(x.json, x.httpStatus)
          : null;
      const errors = {
        groups: partError(g),
        friends: partError(f),
        requests: partError(r),
        pinned: partError(p),
      };
      const firstError = [errors.groups, errors.friends, errors.requests, errors.pinned].find(
        (e) => e !== null,
      );
      const arr = (json: unknown, key: string): unknown[] => {
        const v = asRecord(json)[key];
        return Array.isArray(v) ? v : [];
      };
      const groups = arr(g.json, "groups").map((x) => {
        const o = asRecord(x);
        return { id: str(o.id), name: str(o.name) || str(o.id), members: num(o.members) };
      });
      const friends = arr(f.json, "friends").map((x) => {
        const o = asRecord(x);
        return { uid: str(o.uid), name: str(o.name), zaloName: str(o.zaloName) };
      });
      const pinned = arr(p.json, "pinned").map((x) => str(x)).filter(Boolean);
      // Hội thoại ghim không khớp bạn bè/nhóm nào (vd "My Documents" —
      // tiện ích có sẵn của Zalo, không phải bạn) thì tra tên thật qua
      // /control/chat-info thay vì để giao diện hiện mã số thô. Ghim thường
      // chỉ vài mục; giới hạn 10 lần tra, lỗi từng mục thì bỏ qua mục đó.
      const unresolved = pinned
        .map((raw) => {
          const [t, id] = raw.split(":");
          return { raw, t: t ?? "", id: id ?? "" };
        })
        .filter(
          ({ t, id }) =>
            id !== "" &&
            !(t === "1" && groups.some((x) => x.id === id)) &&
            !(t === "0" && friends.some((x) => x.uid === id)),
        );
      const pinnedNames = await lookupPinnedNames(ctx, unresolved);
      return {
        ok: firstError === undefined,
        error: firstError ?? null,
        errors,
        groups,
        friends,
        requests: arr(r.json, "requests").map((x) => {
          const o = asRecord(x);
          return {
            uid: str(o.uid),
            name: str(o.name),
            message: str(o.message),
            at: typeof o.at === "number" ? o.at : null,
          };
        }),
        pinned,
        pinnedNames,
      };
    },
  }),

  getPinnedThreads: defineAction({
    description: "Chỉ lấy danh sách hội thoại đã ghim (một lệnh nhẹ tới sidecar) kèm tên tra qua chat-info chạy song song — tách khỏi listDirectory nặng (600+ nhóm, 1.300+ bạn) để mục ghim không kẹt chờ cả danh bạ. Chỉ đọc.",
    request: z.object({}),
    response: pinnedResponse,
    privileged: PRIV,
    async handler(ctx): Promise<z.infer<typeof pinnedResponse>> {
      const res = await call(ctx, "GET", "/control/pinned-threads", true);
      if (res.httpStatus !== 200 || asRecord(res.json).ok !== true) {
        return { ok: false, error: errorOf(res.json, res.httpStatus), pinned: [], pinnedNames: {} };
      }
      const rawList = asRecord(res.json).pinned;
      const pinned = (Array.isArray(rawList) ? rawList : []).map((x) => str(x)).filter(Boolean);
      const items = pinned
        .map((raw) => {
          const [t, id] = raw.split(":");
          return { raw, t: t ?? "", id: id ?? "" };
        })
        .filter(({ id }) => id !== "");
      const pinnedNames = await lookupPinnedNames(ctx, items);
      return { ok: true, error: null, pinned, pinnedNames };
    },
  }),

  getGroupMembers: defineAction({
    description: "Lấy danh sách thành viên của một nhóm Zalo qua sidecar.",
    request: z.object({ groupId: z.string().regex(/^\d+$/) }),
    response: membersResponse,
    privileged: PRIV,
    async handler(ctx, args): Promise<z.infer<typeof membersResponse>> {
      const res = await call(
        ctx,
        "GET",
        `/control/group-members?groupId=${encodeURIComponent(args.groupId)}`,
        true,
      );
      const j = asRecord(res.json);
      if (res.httpStatus !== 200 || j.ok !== true) {
        return {
          ok: false,
          error: errorOf(res.json, res.httpStatus),
          total: 0,
          creatorId: "",
          adminIds: [],
          members: [],
        };
      }
      const rawMembers = Array.isArray(j.members) ? j.members : [];
      return {
        ok: true,
        error: null,
        total: num(j.total),
        creatorId: str(j.creatorId),
        adminIds: (Array.isArray(j.adminIds) ? j.adminIds : []).map((x) => str(x)),
        members: rawMembers.map((x) => {
          const o = asRecord(x);
          return { id: str(o.id), displayName: str(o.displayName) };
        }),
      };
    },
  }),

  sendMessage: defineAction({
    description: "Gửi một tin nhắn chữ tới một nhóm hoặc một người qua sidecar Zalo; chỉ chạy khi người dùng bấm gửi trong dashboard.",
    request: z.object({
      threadId: z.string().regex(/^\d+$/),
      threadType: z.union([z.literal(0), z.literal(1)]),
      text: z.string().trim().min(1).max(2000),
    }),
    response: okResponse,
    privileged: PRIV,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const res = await call(ctx, "POST", "/control/send", true, {
        threadId: args.threadId,
        threadType: args.threadType,
        text: args.text,
        actor: "MuseAI Dashboard",
      });
      const j = asRecord(res.json);
      const ok = res.httpStatus === 200 && j.ok === true;
      if (ok) ctx.invalidateQueries();
      return { ok, error: ok ? null : errorOf(res.json, res.httpStatus) };
    },
  }),

  getInsights: defineAction({
    description: "Đếm insight từ kho SQLite của sidecar trong N ngày: top người gửi, tin theo ngày, tin của bot, tin theo loại, top hội thoại. Chỉ đọc, không gửi tin.",
    request: z.object({ days: z.number().int().min(1).max(30).default(7) }),
    response: insightsResponse,
    privileged: [privileged.insightsRead],
    async handler(ctx, args): Promise<z.infer<typeof insightsResponse>> {
      const r = await ctx.executePrivileged(privileged.insightsRead, { days: args.days });
      return { ...r, days: args.days };
    },
  }),

  getHealthHistory: defineAction({
    description: "Đọc lịch sử sức khoẻ từ log watchdog trong N giờ gần nhất, kèm trạng thái hiện tại của sidecar từ /api/health.",
    request: z.object({ hours: z.number().int().min(1).max(168).default(24) }),
    response: healthHistoryResponse,
    privileged: [privileged.watchdogRead, privileged.sidecarCall],
    async handler(ctx, args): Promise<z.infer<typeof healthHistoryResponse>> {
      const [wd, healthRes] = await Promise.all([
        ctx.executePrivileged(privileged.watchdogRead, { hours: args.hours }),
        call(ctx, "GET", "/api/health", false),
      ]);
      let current: z.infer<typeof healthHistoryResponse>["current"] = null;
      if (healthRes.httpStatus === 200) {
        const h = asRecord(healthRes.json);
        const hz = asRecord(h.zalo);
        current = {
          reachable: true,
          status: str(h.status) || "unknown",
          zaloStatus: str(hz.status),
          needsRelogin: hz.needsRelogin === true,
          uptimeMs: num(h.uptimeMs),
        };
      } else {
        current = {
          reachable: false,
          status: "unreachable",
          zaloStatus: "",
          needsRelogin: false,
          uptimeMs: 0,
        };
      }
      return { hours: args.hours, points: wd.points, current };
    },
  }),

  getUpdateCheck: defineAction({
    description: "Kiểm tra repo sidecar có bản mới không bằng 3 lệnh git cố định chỉ đọc (rev-parse, ls-remote, tag). Chỉ báo, không tự cập nhật.",
    request: z.object({}),
    response: updateCheckResponse,
    privileged: [privileged.updateCheck],
    async handler(ctx): Promise<z.infer<typeof updateCheckResponse>> {
      return ctx.executePrivileged(privileged.updateCheck, {});
    },
  }),

  getTelegramStatus: defineAction({
    description: "Cho biết cảnh báo Telegram đã cấu hình và đã nối chat hay chưa. Không trả token, không trả chat ID.",
    request: z.object({}),
    response: telegramStatusResponse,
    privileged: [privileged.telegramStatus],
    async handler(ctx): Promise<z.infer<typeof telegramStatusResponse>> {
      return ctx.executePrivileged(privileged.telegramStatus, {});
    },
  }),

  getInsightSummary: defineAction({
    description: "Đọc bản tóm tắt chủ đề AI mới nhất (insight-summary.json do cron tạo); chưa có file thì trả available=false.",
    request: z.object({}),
    response: insightSummaryResponse,
    privileged: [privileged.insightSummaryRead],
    async handler(ctx): Promise<z.infer<typeof insightSummaryResponse>> {
      return ctx.executePrivileged(privileged.insightSummaryRead, {});
    },
  }),

  restartSidecar: defineAction({
    description: "Khởi động lại sidecar Zalo bằng đúng lệnh systemctl cố định (cùng lệnh watchdog dùng khi sidecar dừng); chỉ chạy khi người dùng xác nhận trong dashboard. Không gửi tin, không đổi cấu hình.",
    request: z.object({}),
    response: okResponse,
    privileged: [privileged.sidecarRestart],
    async handler(ctx): Promise<z.infer<typeof okResponse>> {
      const res = await ctx.executePrivileged(privileged.sidecarRestart, {});
      if (res.ok) ctx.invalidateQueries();
      return res;
    },
  }),

  // ================= ĐỢT 2 — 16 công cụ adapter chỉ đọc =================

  getThreadHistory: defineAction({
    description: "Đọc tin gần nhất của một hội thoại (nhóm hoặc 1-1) từ kho của sidecar qua adapter. Chỉ đọc.",
    request: z.object({
      ...threadArg,
      count: z.number().int().min(1).max(100).default(30),
    }),
    response: historyResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof historyResponse>> {
      const r = await adapter(ctx, "zalo_get_history", {
        threadId: args.threadId,
        threadType: args.threadType,
        count: args.count,
      });
      if (!r.ok) return { ok: false, error: r.error, count: 0, messages: [], backfillStatus: null };
      const o = asRecord(r.result);
      const messages = normMsgs(o.messages);
      return {
        ok: true,
        error: null,
        count: messages.length,
        messages,
        backfillStatus: strOrNull(asRecord(o.backfill).status),
      };
    },
  }),

  getHistoryRange: defineAction({
    description: "Đọc lịch sử một hội thoại trong khoảng thời gian (epoch ms) từ kho của sidecar, có con trỏ phân trang. Chỉ đọc.",
    request: z.object({
      ...threadArg,
      sinceMs: z.number().int().min(0).optional(),
      untilMs: z.number().int().min(0).optional(),
      cursor: z.string().max(64).optional(),
      limit: z.number().int().min(1).max(200).default(50),
    }),
    response: historyRangeResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof historyRangeResponse>> {
      const r = await adapter(ctx, "zalo_get_history_range", {
        threadId: args.threadId,
        threadType: args.threadType,
        ...(args.sinceMs != null ? { sinceMs: args.sinceMs } : {}),
        ...(args.untilMs != null ? { untilMs: args.untilMs } : {}),
        ...(args.cursor ? { cursor: args.cursor } : {}),
        limit: args.limit,
      });
      if (!r.ok) return { ok: false, error: r.error, count: 0, messages: [], nextCursor: null };
      const o = asRecord(r.result);
      const messages = normMsgs(o.messages);
      return {
        ok: true,
        error: null,
        count: messages.length,
        messages,
        nextCursor: strOrNull(o.nextCursor),
      };
    },
  }),

  searchThreadHistory: defineAction({
    description: "Tìm tin trong lịch sử một hội thoại theo nội dung và/hoặc tên người gửi, từ kho của sidecar. Chỉ đọc.",
    request: z.object({
      ...threadArg,
      query: z.string().trim().max(100).optional(),
      sender: z.string().trim().max(60).optional(),
      sinceMs: z.number().int().min(0).optional(),
      limit: z.number().int().min(1).max(40).default(20),
    }),
    response: historySearchResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof historySearchResponse>> {
      const empty = { count: 0, messages: [] as ThreadMessage[], scanned: 0, truncated: false };
      if (!args.query && !args.sender) {
        return { ok: false, error: "Cần nhập từ khoá nội dung hoặc tên người gửi để tìm.", ...empty };
      }
      const r = await adapter(ctx, "zalo_search_history", {
        threadId: args.threadId,
        threadType: args.threadType,
        query: args.query ?? "",
        sender: args.sender ?? "",
        ...(args.sinceMs != null ? { sinceMs: args.sinceMs } : {}),
        limit: args.limit,
      });
      if (!r.ok) return { ok: false, error: r.error, ...empty };
      const o = asRecord(r.result);
      const messages = normMsgs(o.messages);
      return {
        ok: true,
        error: null,
        count: messages.length,
        messages,
        scanned: num(o.scanned),
        truncated: o.truncated === true,
      };
    },
  }),

  findUserByPhone: defineAction({
    description: "Tìm một người dùng Zalo theo số điện thoại qua adapter (chỉ chủ nhân được gọi qua cầu nối). Chỉ đọc; hồ sơ trả về đã rút gọn, không có số điện thoại.",
    request: z.object({ phone: z.string().regex(/^\+?\d{5,15}$/) }),
    response: profileResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof profileResponse>> {
      const r = await adapter(ctx, "zalo_find_user", { phone: args.phone });
      if (!r.ok) return { ok: false, error: r.error, profile: null };
      return { ok: true, error: null, profile: normProfile(r.result) };
    },
  }),

  getUserProfile: defineAction({
    description: "Xem hồ sơ rút gọn của một người dùng Zalo theo UID qua adapter. Chỉ đọc; không trả số điện thoại/ngày sinh/ảnh đại diện.",
    request: z.object({ userId: z.string().regex(/^\d+$/) }),
    response: profileResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof profileResponse>> {
      const r = await adapter(ctx, "zalo_get_user_info", { userId: args.userId });
      if (!r.ok) return { ok: false, error: r.error, profile: null };
      const o = asRecord(r.result);
      const changed = asRecord(o.changed_profiles);
      const unchanged = asRecord(o.unchanged_profiles);
      const raw =
        changed[args.userId] ??
        unchanged[args.userId] ??
        Object.values(changed)[0] ??
        Object.values(unchanged)[0] ??
        r.result;
      return { ok: true, error: null, profile: normProfile(raw) };
    },
  }),

  findFriendByName: defineAction({
    description: "Tìm bạn bè theo tên qua adapter: khớp cả tên gợi nhớ (alias) và tên hiển thị Zalo, không phân biệt dấu/hoa-thường, khớp một phần. Chỉ đọc.",
    request: z.object({
      query: z.string().trim().min(1).max(100),
      limit: z.number().int().min(1).max(20).default(10),
    }),
    response: findFriendResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof findFriendResponse>> {
      const r = await adapter(ctx, "zalo_find_user_by_name", {
        query: args.query,
        limit: args.limit,
      });
      if (!r.ok) return { ok: false, error: r.error, totalFriends: 0, matchedTotal: 0, matches: [] };
      const o = asRecord(r.result);
      const matches = (Array.isArray(o.matches) ? o.matches : []).map((x) => {
        const m = asRecord(x);
        return {
          uid: str(m.uid),
          name: str(m.name),
          zaloName: str(m.zaloName),
          matched: str(m.matched),
        };
      });
      return {
        ok: true,
        error: null,
        totalFriends: num(o.totalFriends),
        matchedTotal: num(o.matchedTotal),
        matches,
      };
    },
  }),

  getGroupInfoLive: defineAction({
    description: "Xem thông tin live của một nhóm Zalo (tên, số thành viên, trưởng nhóm, cài đặt chính) qua adapter. Chỉ đọc.",
    request: z.object({ groupId: z.string().regex(/^\d+$/) }),
    response: groupInfoLiveResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof groupInfoLiveResponse>> {
      const r = await adapter(ctx, "zalo_get_group_info", { threadId: args.groupId });
      if (!r.ok) return { ok: false, error: r.error, group: null };
      const map = asRecord(asRecord(r.result).gridInfoMap);
      const g = asRecord(map[args.groupId] ?? Object.values(map)[0]);
      if (!str(g.groupId)) return { ok: false, error: "Không lấy được thông tin nhóm này.", group: null };
      const s = asRecord(g.setting);
      return {
        ok: true,
        error: null,
        group: {
          groupId: str(g.groupId),
          name: str(g.name),
          desc: str(g.desc),
          creatorId: str(g.creatorId),
          totalMember: num(g.totalMember),
          maxMember: num(g.maxMember),
          createdTime: numOrNull(g.createdTime),
          memberIds: (Array.isArray(g.memVerList) ? g.memVerList : [])
            .map((x) => str(x).replace(/_\d+$/, ""))
            .filter(Boolean),
          adminIds: strList(g.adminIds, 200),
          settings: {
            joinAppr: num(s.joinAppr) === 1,
            enableMsgHistory: num(s.enableMsgHistory) === 1,
            lockSendMsg: num(s.lockSendMsg) === 1,
            lockCreatePoll: num(s.lockCreatePoll) === 1,
          },
        },
      };
    },
  }),

  searchStickers: defineAction({
    description: "Tìm sticker Zalo theo từ khoá qua adapter. Chỉ tìm và xem — dashboard không gửi sticker. Chỉ đọc.",
    request: z.object({
      keyword: z.string().trim().min(1).max(60),
      limit: z.number().int().min(1).max(50).default(10),
    }),
    response: stickerSearchResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof stickerSearchResponse>> {
      const r = await adapter(ctx, "zalo_search_stickers", {
        keyword: args.keyword,
        limit: args.limit,
      });
      if (!r.ok) return { ok: false, error: r.error, stickers: [] };
      const list = Array.isArray(r.result) ? r.result : [];
      return {
        ok: true,
        error: null,
        stickers: list.map((x) => {
          const o = asRecord(x);
          return { stickerId: num(o.sticker_id), cateId: num(o.cate_id), type: num(o.type) };
        }),
      };
    },
  }),

  getStickerDetail: defineAction({
    description: "Xem chi tiết một sticker Zalo theo id (ảnh, số khung, thời lượng) qua adapter. Chỉ đọc.",
    request: z.object({ stickerId: z.number().int().positive() }),
    response: stickerDetailResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof stickerDetailResponse>> {
      const r = await adapter(ctx, "zalo_get_sticker_detail", { stickerIds: args.stickerId });
      if (!r.ok) return { ok: false, error: r.error, detail: null };
      const list = Array.isArray(r.result) ? r.result : [];
      const o = asRecord(list[0]);
      if (!num(o.id)) return { ok: false, error: "Không lấy được chi tiết sticker này.", detail: null };
      return {
        ok: true,
        error: null,
        detail: {
          id: num(o.id),
          cateId: num(o.cateId),
          type: num(o.type),
          stickerUrl: strOrNull(o.stickerUrl),
          stickerSpriteUrl: strOrNull(o.stickerSpriteUrl),
          stickerWebpUrl: strOrNull(o.stickerWebpUrl),
          totalFrames: num(o.totalFrames),
          duration: num(o.duration),
        },
      };
    },
  }),

  webSearch: defineAction({
    description: "Tìm kiếm web công khai (Bing, dự phòng DuckDuckGo lite) qua công cụ tra cứu của adapter. Chỉ đọc.",
    request: z.object({
      query: z.string().trim().min(1).max(300),
      limit: z.number().int().min(1).max(10).default(5),
    }),
    response: webSearchResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof webSearchResponse>> {
      const r = await adapter(ctx, "zalo_web_search", { query: args.query, limit: args.limit });
      if (!r.ok) return { ok: false, error: r.error, source: null, note: null, results: [] };
      const o = asRecord(r.result);
      const results = (Array.isArray(o.results) ? o.results : []).map((x) => {
        const it = asRecord(x);
        return { title: str(it.title), url: str(it.url), snippet: str(it.snippet) };
      });
      return {
        ok: true,
        error: null,
        source: strOrNull(o.source),
        note: strOrNull(o.note),
        results,
      };
    },
  }),

  webRead: defineAction({
    description: "Đọc nội dung văn bản của một trang web công khai (chỉ http/https công cộng, chặn địa chỉ nội bộ) qua adapter. Chỉ đọc.",
    request: z.object({ url: z.string().trim().min(1).max(2000) }),
    response: webReadResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof webReadResponse>> {
      if (!isPublicHttpUrl(args.url)) {
        return {
          ok: false,
          error: "Chỉ đọc được địa chỉ web công cộng (http/https) — không đọc địa chỉ nội bộ, localhost hay IP riêng.",
          pages: [],
        };
      }
      const r = await adapter(ctx, "zalo_web_read", { url: args.url });
      if (!r.ok) return { ok: false, error: r.error, pages: [] };
      const o = asRecord(r.result);
      const pages = (Array.isArray(o.pages) ? o.pages : []).map((x) => {
        const p = asRecord(x);
        return {
          url: str(p.url),
          text: strOrNull(p.text),
          truncated: p.truncated === true,
          error: strOrNull(p.error),
        };
      });
      return { ok: true, error: null, pages };
    },
  }),

  academicSearch: defineAction({
    description: "Tra cứu học thuật qua adapter: tìm bài báo (PubMed/Crossref/OpenAlex/arXiv/Europe PMC/CORE), tạo trích dẫn theo DOI, tìm PDF mở, đọc toàn văn PMC, tra tạp chí DOAJ. Chỉ đọc.",
    request: z.object({
      action: z.enum(["search", "cite", "find_pdf", "fulltext", "journal"]).default("search"),
      query: z.string().trim().max(300).optional(),
      doi: z.string().trim().max(120).optional(),
      source: z
        .enum(["pubmed", "crossref", "openalex", "core", "arxiv", "europepmc"])
        .default("pubmed"),
      limit: z.number().int().min(1).max(10).default(5),
      style: z
        .enum(["apa", "ieee", "vancouver", "harvard", "chicago", "mla"])
        .default("apa"),
    }),
    response: academicResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof academicResponse>> {
      const base = {
        mode: args.action,
        source: null as string | null,
        results: [] as z.infer<typeof academicResponse>["results"],
        citation: null as string | null,
        links: [] as z.infer<typeof academicResponse>["links"],
        openAccess: null as string | null,
        fulltext: null as z.infer<typeof academicResponse>["fulltext"],
        journals: [] as Record<string, unknown>[],
      };
      if (args.action === "search" && !args.query) {
        return { ok: false, error: "Cần nhập từ khoá để tìm bài báo.", ...base };
      }
      if ((args.action === "cite" || args.action === "find_pdf") && !args.doi) {
        return { ok: false, error: "Cần nhập DOI cho thao tác này.", ...base };
      }
      if (args.action === "fulltext" && !args.doi && !args.query) {
        return { ok: false, error: "Cần nhập DOI hoặc mã PMC để đọc toàn văn.", ...base };
      }
      if (args.action === "journal" && !args.query) {
        return { ok: false, error: "Cần nhập ISSN hoặc tên tạp chí.", ...base };
      }
      const r = await adapter(ctx, "zalo_academic_search", {
        action: args.action,
        ...(args.query ? { query: args.query } : {}),
        ...(args.doi ? { doi: args.doi } : {}),
        source: args.source,
        limit: args.limit,
        style: args.style,
      });
      if (!r.ok) return { ok: false, error: r.error, ...base };
      const o = asRecord(r.result);
      const out = { ...base, source: strOrNull(o.source) };
      if (args.action === "search") {
        out.results = (Array.isArray(o.results) ? o.results : []).map((x) => {
          const it = asRecord(x);
          return {
            title: str(it.title),
            authors: strList(it.authors, 6),
            venue: str(it.venue ?? it.journal),
            year: str(it.year ?? it.date),
            doi: strOrNull(it.doi),
            url: strOrNull(it.url),
            abstract: strOrNull(it.abstract),
            citedBy: numOrNull(it.cited_by),
            pdf: strOrNull(it.pdf),
          };
        });
      } else if (args.action === "cite") {
        out.citation = strOrNull(o.citation);
      } else if (args.action === "find_pdf") {
        out.openAccess = strOrNull(o.open_access);
        out.links = (Array.isArray(o.links) ? o.links : []).map((x) => {
          const l = asRecord(x);
          return { url: str(l.url), isPdf: l.is_pdf === true, host: str(l.host) };
        });
      } else if (args.action === "fulltext") {
        out.fulltext = {
          pmcid: str(o.pmcid),
          title: strOrNull(o.title),
          url: strOrNull(o.url),
          text: str(o.text),
          truncated: o.truncated === true,
        };
      } else if (args.action === "journal") {
        out.journals = (Array.isArray(o.journals) ? o.journals : []).map((x) => asRecord(x));
      }
      return { ok: true, error: null, ...out };
    },
  }),

  weather: defineAction({
    description: "Thời tiết hiện tại và dự báo theo địa điểm (Open-Meteo) qua adapter. Chỉ đọc.",
    request: z.object({
      place: z.string().trim().min(1).max(80),
      days: z.number().int().min(1).max(7).default(3),
    }),
    response: weatherResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof weatherResponse>> {
      const empty = { place: null, now: null, forecast: [] as z.infer<typeof weatherResponse>["forecast"], source: null };
      const r = await adapter(ctx, "zalo_weather", { place: args.place, days: args.days });
      if (!r.ok) return { ok: false, error: r.error, ...empty };
      const o = asRecord(r.result);
      const n = asRecord(o.now);
      const forecast = (Array.isArray(o.forecast) ? o.forecast : []).map((x) => {
        const d = asRecord(x);
        return {
          date: str(d.date),
          sky: str(d.sky),
          minC: numOrNull(d.min_c),
          maxC: numOrNull(d.max_c),
          rainChancePct: numOrNull(d.rain_chance_pct),
          rainMm: numOrNull(d.rain_mm),
          uvMax: numOrNull(d.uv_max),
        };
      });
      return {
        ok: true,
        error: null,
        place: strOrNull(o.place),
        now: str(n.time)
          ? {
              time: str(n.time),
              sky: str(n.sky),
              tempC: numOrNull(n.temp_c),
              feelsLikeC: numOrNull(n.feels_like_c),
              humidityPct: numOrNull(n.humidity_pct),
              rainMm: numOrNull(n.rain_mm),
              windKmh: numOrNull(n.wind_kmh),
            }
          : null,
        forecast,
        source: strOrNull(o.source),
      };
    },
  }),

  exchangeRate: defineAction({
    description: "Quy đổi tiền tệ theo tỷ giá công khai (Frankfurter/Currency-api) qua adapter. Chỉ đọc.",
    request: z.object({
      base: z.string().regex(/^[A-Za-z]{3}$/),
      target: z.string().regex(/^[A-Za-z]{3}$/),
      amount: z.number().positive().max(1e14).default(1),
    }),
    response: exchangeResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof exchangeResponse>> {
      const head = {
        base: args.base.toUpperCase(),
        target: args.target.toUpperCase(),
        amount: args.amount,
      };
      const r = await adapter(ctx, "zalo_exchange_rate", {
        base: head.base,
        target: head.target,
        amount: args.amount,
      });
      if (!r.ok) return { ok: false, error: r.error, ...head, rate: null, result: null, date: null, source: null };
      const o = asRecord(r.result);
      return {
        ok: true,
        error: null,
        ...head,
        rate: numOrNull(o.rate),
        result: numOrNull(o.result),
        date: strOrNull(o.date),
        source: strOrNull(o.source),
      };
    },
  }),

  dictionary: defineAction({
    description: "Tra từ điển (Free Dictionary cho tiếng Anh, Wiktionary cho tiếng khác) qua adapter. Chỉ đọc.",
    request: z.object({
      word: z.string().trim().min(1).max(60),
      lang: z.string().trim().min(2).max(8).default("en"),
    }),
    response: dictionaryResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof dictionaryResponse>> {
      const head = { word: args.word, lang: args.lang };
      const empty = { phonetic: [] as string[], audio: null, meanings: [] as z.infer<typeof dictionaryResponse>["meanings"], url: null, source: null };
      const r = await adapter(ctx, "zalo_dictionary", { word: args.word, lang: args.lang });
      if (!r.ok) return { ok: false, error: r.error, ...head, ...empty };
      const o = asRecord(r.result);
      const meanings = (Array.isArray(o.meanings) ? o.meanings : []).map((x) => {
        const m = asRecord(x);
        return {
          partOfSpeech: str(m.part_of_speech),
          definitions: (Array.isArray(m.definitions) ? m.definitions : []).map((d) => {
            const dd = asRecord(d);
            return { definition: str(dd.definition), example: strOrNull(dd.example) };
          }),
          synonyms: strList(m.synonyms, 6),
          antonyms: strList(m.antonyms, 6),
        };
      });
      return {
        ok: true,
        error: null,
        word: str(o.word) || args.word,
        lang: str(o.lang) || args.lang,
        phonetic: strList(o.phonetic, 3),
        audio: strOrNull(o.audio),
        meanings,
        url: strOrNull(o.url),
        source: strOrNull(o.source),
      };
    },
  }),

  species: defineAction({
    description: "Tra cứu một loài sinh vật (iNaturalist + GBIF) qua adapter; nên tra bằng tên khoa học hoặc tiếng Anh. Chỉ đọc.",
    request: z.object({ name: z.string().trim().min(1).max(80) }),
    response: speciesResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx, args): Promise<z.infer<typeof speciesResponse>> {
      const empty = {
        scientificName: null, commonName: null, rank: null, observations: null,
        extinct: null, photo: null, photoCredit: null, wikipedia: null, url: null,
        otherMatches: [] as string[], classification: {} as Record<string, string>,
        gbif: null, source: null,
      };
      const r = await adapter(ctx, "zalo_species", { name: args.name });
      if (!r.ok) return { ok: false, error: r.error, ...empty };
      const o = asRecord(r.result);
      const cls = asRecord(o.classification);
      const classification: Record<string, string> = {};
      for (const [k, v] of Object.entries(cls)) {
        if (typeof v === "string" && v) classification[k] = v;
      }
      return {
        ok: true,
        error: null,
        scientificName: strOrNull(o.scientific_name),
        commonName: strOrNull(o.common_name_vi_or_en),
        rank: strOrNull(o.rank),
        observations: numOrNull(o.observations),
        extinct: typeof o.extinct === "boolean" ? o.extinct : null,
        photo: strOrNull(o.photo),
        photoCredit: strOrNull(o.photo_credit),
        wikipedia: strOrNull(o.wikipedia),
        url: strOrNull(o.url),
        otherMatches: strList(o.other_matches, 4),
        classification,
        gbif: strOrNull(o.gbif),
        source: strOrNull(o.source),
      };
    },
  }),

  // ================= P3.9 — 2 toggle Auto AI chat + HITL =================
  // Đọc/ghi CHỈ qua tool của adapter (zalo_get_settings / zalo_set_settings),
  // không bao giờ đọc/ghi thẳng bảng settings trong zalo.sqlite.

  getZaloSettings: defineAction({
    description: "Đọc 2 cài đặt toggle của bot (Auto AI chat, HITL) qua tool zalo_get_settings của adapter, kèm mốc cập nhật và cờ key nào đang dùng giá trị mặc định. Chỉ đọc.",
    request: z.object({}),
    response: zaloSettingsResponse,
    privileged: [privileged.adapterCall],
    async handler(ctx): Promise<z.infer<typeof zaloSettingsResponse>> {
      const defaults = { auto_ai_chat: "off" as const, hitl: "on" as const };
      const r = await adapter(ctx, "zalo_get_settings", {});
      if (!r.ok) {
        return {
          ok: false,
          error: r.error,
          settings: defaults,
          updatedAtMs: { auto_ai_chat: null, hitl: null },
          stored: { auto_ai_chat: false, hitl: false },
          defaults,
        };
      }
      const o = asRecord(r.result);
      const s = asRecord(o.settings);
      const u = asRecord(o.updated_at_ms);
      const st = asRecord(o.stored);
      const d = asRecord(o.defaults);
      return {
        ok: true,
        error: null,
        settings: {
          auto_ai_chat: normOnOff(s.auto_ai_chat, "off"),
          hitl: normOnOff(s.hitl, "on"),
        },
        updatedAtMs: {
          auto_ai_chat: numOrNull(u.auto_ai_chat),
          hitl: numOrNull(u.hitl),
        },
        stored: { auto_ai_chat: st.auto_ai_chat === true, hitl: st.hitl === true },
        defaults: {
          auto_ai_chat: normOnOff(d.auto_ai_chat, "off"),
          hitl: normOnOff(d.hitl, "on"),
        },
      };
    },
  }),

  setZaloSettings: defineAction({
    description: "Đổi 1 hoặc cả 2 toggle của bot (Auto AI chat, HITL) qua tool zalo_set_settings của adapter (đường ghi riêng, adapter tự kiểm tra chủ nhân). Trả về trạng thái sau khi ghi để giao diện vẽ lại từ máy chủ.",
    request: z.object({
      settings: z
        .object({
          auto_ai_chat: onOffSchema.optional(),
          hitl: onOffSchema.optional(),
        })
        .refine((s) => s.auto_ai_chat !== undefined || s.hitl !== undefined, {
          message: "Cần ít nhất một cài đặt để đổi (auto_ai_chat hoặc hitl).",
        }),
    }),
    response: setZaloSettingsResponse,
    privileged: [privileged.setZaloSettings],
    async handler(ctx, args): Promise<z.infer<typeof setZaloSettingsResponse>> {
      const r = await ctx.executePrivileged(privileged.setZaloSettings, {
        settings: args.settings,
      });
      if (!r.ok || !r.settings) {
        return {
          ok: false,
          error: r.error ?? "Adapter không trả về trạng thái sau khi ghi.",
          updated: [],
          settings: null,
        };
      }
      const updated: z.infer<typeof setZaloSettingsResponse>["updated"] = [];
      for (const key of ["auto_ai_chat", "hitl"] as const) {
        const e = r.updated[key];
        if (e && (e.value === "on" || e.value === "off")) {
          updated.push({ key, value: e.value, updatedAtMs: e.updated_at_ms });
        }
      }
      return {
        ok: true,
        error: null,
        updated,
        settings: {
          auto_ai_chat: normOnOff(r.settings.auto_ai_chat, "off"),
          hitl: normOnOff(r.settings.hitl, "on"),
        },
      };
    },
  }),
} satisfies ActionsModule;
