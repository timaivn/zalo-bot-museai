import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api, type ApiResponse } from "./api";

type Overview = ApiResponse<typeof api, "getOverview">;
type QrState = ApiResponse<typeof api, "getQrState">;
type Directory = ApiResponse<typeof api, "listDirectory">;
type Group = Directory["groups"][number];
type Friend = Directory["friends"][number];

type Insights = ApiResponse<typeof api, "getInsights">;
type HealthHistory = ApiResponse<typeof api, "getHealthHistory">;

// P3.9 — 2 toggle Auto AI chat + HITL ở mục "AI tự động" (panel Thêm)
type ZaloSettings = ApiResponse<typeof api, "getZaloSettings">;
type SettingKey = "auto_ai_chat" | "hitl";
type OnOff = "on" | "off";

// Đợt 2 — kiểu dữ liệu của 16 công cụ adapter chỉ đọc
type ThreadHistory = ApiResponse<typeof api, "getThreadHistory">;
type ThreadMessage = ThreadHistory["messages"][number];
type UserProfile = NonNullable<ApiResponse<typeof api, "getUserProfile">["profile"]>;

type Target = { id: string; type: 0 | 1; name: string };
// 6 nhóm theo việc người dùng làm (Trạng thái & Sức khỏe, Danh bạ, Nhóm,
// Hội thoại, Gửi tin, Tra cứu) + Tổng quan làm màn hình đầu + Insight.
type TabId =
  | "overview"
  | "health"
  | "contacts"
  | "groups"
  | "threads"
  | "send"
  | "lookup"
  | "insight"
  | "auto"
  | "more";

const PAGE = 10;
const RECENT_KEY = "zalo-dash-recent-v1";
const RECENT_MAX = 8;

function fmtUptime(ms: number): string {
  if (!ms) return "—";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} ngày ${h} giờ`;
  if (h > 0) return `${h} giờ ${m} phút`;
  return `${m} phút`;
}

function fmtTime(ms: number | null): string {
  if (!ms) return "chưa có";
  return new Date(ms).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

function fmtClock(ms: number): string {
  return new Date(ms).toLocaleTimeString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function accountName(o: Overview | undefined, q: QrState | undefined): string {
  return (
    o?.health?.zalo.displayName ||
    o?.account?.display_name ||
    o?.account?.displayName ||
    q?.account?.display_name ||
    q?.account?.displayName ||
    ""
  );
}

function accountUid(o: Overview | undefined, q: QrState | undefined): string {
  return (
    o?.health?.zalo.userId ||
    o?.account?.user_id ||
    o?.account?.userId ||
    q?.account?.user_id ||
    q?.account?.userId ||
    ""
  );
}

function norm(s: string): string {
  return (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .trim()
    .replace(/\s+/g, " ");
}

// Tên hiển thị của một người bạn: khi tên gợi nhớ (name, do chủ nhân đặt)
// khác tên hiển thị Zalo (zaloName) thì hiện cả hai dạng "Alias (Tên Zalo)"
// để phân biệt đúng người, ví dụ "Darling (Thanh Hiếu)".
function friendDisplayName(f: { name: string; zaloName: string; uid: string }): string {
  const alias = (f.name ?? "").trim();
  const display = (f.zaloName ?? "").trim();
  if (alias && display && norm(alias) !== norm(display)) return `${alias} (${display})`;
  return alias || display || f.uid;
}

// Khớp tìm kiếm theo TỪNG trường tên riêng biệt (không nối chuỗi): khớp nếu
// từ khoá (đã bỏ dấu qua norm) là một phần của name HOẶC của zaloName.
// Nhờ norm nên không phân biệt dấu và hoa/thường, gõ không dấu vẫn khớp.
function friendNameMatches(
  f: { name: string; zaloName: string },
  qNorm: string,
): boolean {
  if (!qNorm) return true;
  return norm(f.name ?? "").includes(qNorm) || norm(f.zaloName ?? "").includes(qNorm);
}

function loadRecent(): Target[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (x): x is Target =>
          typeof x === "object" &&
          x !== null &&
          typeof (x as Target).id === "string" &&
          ((x as Target).type === 0 || (x as Target).type === 1) &&
          typeof (x as Target).name === "string",
      )
      .slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}

function Section(props: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-[var(--text)]">{props.title}</h2>
        {props.right}
      </div>
      {props.children}
    </section>
  );
}

function Row(props: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <span className="text-sm text-[var(--dim)]">{props.label}</span>
      <span className="text-right text-sm text-[var(--text)]">{props.children}</span>
    </div>
  );
}

function Stat(props: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-[var(--surface2)] px-3 py-2.5">
      <p className="text-xs text-[var(--dim)]">{props.label}</p>
      <p className="mono mt-0.5 break-words text-sm font-medium leading-snug text-[var(--text)]">
        {props.value}
      </p>
    </div>
  );
}

// Danh sách tin nhắn của một hội thoại (đợt 2 — tab Hội thoại): người gửi,
// giờ theo giờ Việt Nam, loại tin khi không phải tin chữ, nội dung giữ
// nguyên xuống dòng. Tin rỗng (đã thu hồi / chỉ có đính kèm) ghi rõ.
function MessageList(props: { messages: ThreadMessage[] }) {
  if (props.messages.length === 0) {
    return <p className="text-sm text-[var(--dim)]">Không có tin nào.</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {props.messages.map((m, i) => (
        <li
          key={m.msgId ?? `${m.ts}-${i}`}
          className="rounded-lg bg-[var(--surface2)] px-3 py-2"
        >
          <p className="text-xs leading-relaxed text-[var(--dim)]">
            <span className="font-medium text-[var(--text)]">
              {m.senderName || m.senderUid}
            </span>
            {m.isSelf ? " · của tài khoản bot" : ""} · {fmtTime(m.ts)}
            {m.msgType && m.msgType !== "webchat" && m.msgType !== "chat.text" ? (
              <span className="mono"> · {m.msgType}</span>
            ) : null}
          </p>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text)]">
            {m.text || "(tin không có nội dung chữ — đính kèm hoặc đã thu hồi)"}
          </p>
        </li>
      ))}
    </ul>
  );
}

// Thẻ hồ sơ rút gọn (đợt 2 — tab Danh bạ): chỉ các trường an toàn máy chủ
// đã lọc (không số điện thoại, không ngày sinh, không ảnh đại diện).
function ProfileCard(props: {
  profile: UserProfile;
  onSend?: (p: UserProfile) => void;
}) {
  const p = props.profile;
  const bothNames =
    p.displayName && p.zaloName && norm(p.displayName) !== norm(p.zaloName);
  return (
    <div className="rounded-lg bg-[var(--surface2)] p-3">
      <div className="flex items-start gap-2.5">
        <AvatarChip name={p.displayName || p.zaloName || p.uid} />
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-medium leading-snug text-[var(--text)]">
            {bothNames ? `${p.displayName} (${p.zaloName})` : p.displayName || p.zaloName || p.uid}
          </p>
          <p className="mono break-all text-xs text-[var(--dim)]">UID {p.uid}</p>
        </div>
        {props.onSend && (
          <button
            type="button"
            aria-label={`Chọn ${p.displayName || p.zaloName || p.uid} để gửi tin`}
            onClick={() => props.onSend?.(p)}
            className="shrink-0 rounded-lg border border-[var(--accent)] px-3 py-2.5 text-sm font-medium text-[var(--accent)]"
          >
            Gửi tin
          </button>
        )}
      </div>
      <div className="mt-2 grid gap-x-6 sm:grid-cols-2">
        {p.username ? (
          <Row label="Username">
            <span className="mono">{p.username}</span>
          </Row>
        ) : null}
        <Row label="Giới tính">
          {p.gender === 0 ? "Nam" : p.gender === 1 ? "Nữ" : "—"}
        </Row>
        <Row label="Quan hệ">
          {p.isFriend === null ? "—" : p.isFriend ? "Đã là bạn bè" : "Chưa phải bạn bè"}
        </Row>
        {p.status ? (
          <Row label="Trạng thái">
            <span className="whitespace-pre-wrap break-words">{p.status}</span>
          </Row>
        ) : null}
      </div>
    </div>
  );
}

function fmtNum(n: number): string {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 }).format(n);
}

// Thẻ tạp chí DOAJ (đợt 2 — tab Tra cứu): kết quả gốc có nhiều trường hỗn
// hợp (chuỗi/mảng/đúng-sai) nên hiện các trường chính đã biết, bỏ qua phần
// còn lại thay vì đoán cấu trúc.
function JournalCard(props: { journal: Record<string, unknown> }) {
  const j = props.journal;
  const asText = (v: unknown): string => {
    if (typeof v === "string") return v;
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    if (Array.isArray(v)) return v.map(asText).filter(Boolean).join(", ");
    return "";
  };
  const title = asText(j.title) || "(không rõ tên)";
  const url = asText(j.url);
  return (
    <li className="rounded-lg bg-[var(--surface2)] px-3 py-2">
      <p className="break-words text-sm font-medium text-[var(--text)]">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer" className="text-[var(--accent)] underline">
            {title}
          </a>
        ) : (
          title
        )}
      </p>
      {asText(j.publisher) && (
        <p className="text-xs text-[var(--dim)]">Nhà xuất bản: {asText(j.publisher)}</p>
      )}
      {asText(j.issn) && <p className="mono text-xs text-[var(--dim)]">ISSN: {asText(j.issn)}</p>}
      {asText(j.apc) && <p className="text-xs text-[var(--dim)]">Phí đăng bài (APC): {asText(j.apc)}</p>}
      {asText(j.license) && (
        <p className="text-xs text-[var(--dim)]">Giấy phép: {asText(j.license)}</p>
      )}
      {asText(j.peer_review) && (
        <p className="text-xs text-[var(--dim)]">Phản biện: {asText(j.peer_review)}</p>
      )}
    </li>
  );
}

const CURRENCIES = ["USD", "VND", "EUR", "JPY", "CNY", "KRW", "GBP", "AUD", "SGD", "THB"];

// Hàng công cụ đang tắt: nút hiển thị dạng đã khóa (disabled) kèm nhãn rõ
// "chưa mở, cần duyệt riêng" — không hiện như nút dùng được.
function DisabledToolRow(props: { name: string; desc: string }) {
  return (
    <li className="flex items-center gap-3 rounded-lg bg-[var(--surface2)] px-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-[var(--text)]">{props.name}</p>
        <p className="text-sm text-[var(--dim)]">{props.desc}</p>
      </div>
      <button
        type="button"
        disabled
        aria-label={`${props.name} — chưa mở, cần duyệt riêng`}
        className="shrink-0 cursor-not-allowed rounded-lg border border-[var(--border)] px-3 py-2.5 text-sm font-medium text-[var(--dim)] opacity-60"
      >
        Chưa mở — cần duyệt riêng
      </button>
    </li>
  );
}

// Dòng chế độ hiệu lực của mục AI tự động — suy ra từ ma trận Q9 của plan
// đợt 3, KHÔNG phải toggle thứ ba: chỉ là cách đọc 2 toggle cùng lúc.
function settingsModeText(s: { auto_ai_chat: OnOff; hitl: OnOff }): string {
  if (s.auto_ai_chat === "off") return "Chỉ soạn nháp chờ duyệt";
  if (s.hitl === "on") return "Bán tự động: tự soạn nháp, chờ duyệt từng tin";
  return "Tự gửi (chỉ trong danh mục an toàn Q10)";
}

// Một công tắc bật/tắt cho mục AI tự động (P3.9). Component này không tự
// giữ trạng thái: trạng thái hiển thị luôn là giá trị máy chủ trả về, gạt
// xong phải chờ ghi thành công rồi đọc lại mới đổi hình.
function SettingToggle(props: {
  label: string;
  on: boolean;
  onText: string;
  offText: string;
  updatedAtMs: number | null;
  stored: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--text)]">{props.label}</p>
        <p className="mt-0.5 text-sm leading-snug text-[var(--dim)]">
          {props.on ? props.onText : props.offText}
        </p>
        <p className="mono mt-1 text-xs text-[var(--dim)]">
          {props.stored
            ? `Cập nhật lần cuối: ${fmtTime(props.updatedAtMs)}`
            : "Chưa có trong kho — đang dùng giá trị mặc định"}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={props.on}
        aria-label={`Bật/tắt ${props.label}`}
        disabled={props.disabled}
        onClick={props.onToggle}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
          props.on
            ? "bg-[var(--accent)]"
            : "border border-[var(--border)] bg-[var(--surface2)]"
        }`}
      >
        <span
          aria-hidden
          className="absolute top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-white shadow transition-all"
          style={{ left: props.on ? "calc(100% - 26px)" : "2px" }}
        />
      </button>
    </div>
  );
}

// Giải thích hai khái niệm hay bị nhầm: "degraded" (cầu nối bridge) khác
// hẳn "listener đã nối" (bot vẫn đang nghe tin Zalo bình thường).
function HealthExplainer(props: { healthStatus: string; bridgeClients: number; listenerOk: boolean }) {
  return (
    <div className="flex flex-col gap-2 text-sm leading-relaxed text-[var(--text)]">
      <p>
        <strong>Listener đã nối</strong> nghĩa là bot đang nghe tin nhắn Zalo bình thường — đây
        mới là dấu hiệu bot sống. Hiện tại:{" "}
        {props.listenerOk ? (
          <span className="font-medium text-[var(--ok)]">listener đang nối, bot đang nghe tin.</span>
        ) : (
          <span className="font-medium text-[var(--warn)]">
            listener chưa nối — kiểm tra đăng nhập ở tab Tổng quan.
          </span>
        )}
      </p>
      <p>
        Chữ <span className="mono font-medium">degraded</span> (hiện tại:{" "}
        <span className="mono">{props.healthStatus}</span>) nói về <em>cầu nối</em> — đường để
        các chương trình khác (như trợ lý MuseAI) gọi vào sidecar. Cầu nối chỉ có người dùng{" "}
        <strong>trong lúc một lệnh đang chạy</strong>; lúc rảnh, số client cầu nối = 0 (hiện tại:{" "}
        {props.bridgeClients}) và sidecar tự ghi <span className="mono">degraded</span>.{" "}
        <strong>Đó là trạng thái bình thường, không phải lỗi</strong> — đừng nhầm với listener:
        listener vẫn nối và bot vẫn nghe tin kể cả khi hiện chữ degraded.
      </p>
    </div>
  );
}

function AvatarChip(props: { name: string }) {
  const ch = (props.name.trim().charAt(0) || "?").toUpperCase();
  return (
    <span
      aria-hidden
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-semibold text-white"
    >
      {ch}
    </span>
  );
}

// Thanh tab cố định ở đáy (mẫu Flashcards / Player): 4 tab chính + "Thêm".
// 4 mục còn lại nằm trong panel Thêm — mỗi mục vẫn render panel riêng của
// nó khi được chọn, tab Thêm luôn được làm nổi bật trong lúc đang ở đó.
const BOTTOM_TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Tổng quan" },
  { id: "contacts", label: "Danh bạ" },
  { id: "groups", label: "Nhóm" },
  { id: "send", label: "Gửi tin" },
];

const MORE_TABS: { id: TabId; label: string; desc: string }[] = [
  {
    id: "auto",
    label: "AI tự động",
    desc: "Bật/tắt Auto AI chat và HITL — quyết định bot soạn nháp hay tự gửi",
  },
  {
    id: "health",
    label: "Sức khỏe",
    desc: "Sức khỏe theo thời gian, khởi động lại sidecar, cập nhật, phân quyền và nhật ký",
  },
  {
    id: "threads",
    label: "Hội thoại",
    desc: "Xem lịch sử, xem theo khoảng ngày và tìm tin trong từng hội thoại",
  },
  {
    id: "lookup",
    label: "Tra cứu",
    desc: "Tìm web, đọc trang, học thuật, thời tiết, tỉ giá, từ điển và tra cứu loài",
  },
  {
    id: "insight",
    label: "Insight",
    desc: "Tóm tắt chủ đề bằng AI và hoạt động tin nhắn 7 / 30 ngày gần nhất",
  },
];

const MORE_IDS: TabId[] = ["more", "auto", "health", "threads", "lookup", "insight"];

// Công cụ gửi đã viết sẵn trong adapter nhưng ĐANG TẮT — mỗi cái cần duyệt
// riêng mới mở được, nên hiện dạng nút đã khóa, không bấm được.
const DISABLED_SEND_TOOLS: { name: string; desc: string }[] = [
  { name: "Gửi tin thoại", desc: "Gửi một đoạn ghi âm tới nhóm hoặc một người." },
  { name: "Gửi tệp đính kèm", desc: "Gửi file từ máy này qua Zalo." },
  { name: "Tạo & gửi PDF", desc: "Tạo tài liệu PDF rồi gửi qua Zalo." },
  { name: "Gửi ảnh / media", desc: "Gửi ảnh hoặc media tới một hội thoại." },
];

const KIND_LABELS: { key: keyof Insights["kinds"]; label: string }[] = [
  { key: "text", label: "Tin chữ" },
  { key: "photo", label: "Ảnh" },
  { key: "video", label: "Video" },
  { key: "sticker", label: "Sticker" },
  { key: "voice", label: "Tin thoại" },
  { key: "link", label: "Link / chia sẻ" },
  { key: "file", label: "Tệp" },
  { key: "poll", label: "Bình chọn" },
  { key: "other", label: "Khác" },
];

const EVENT_LABELS: Record<string, string> = {
  ok: "Ổn định",
  recovered: "Đã hồi phục",
  flap_recovered: "Chập chờn, đã tự hồi phục",
  heartbeat: "Nhịp tim — vẫn khỏe",
  down: "Sidecar dừng",
  restarted: "Đã khởi động lại",
  restart_in_progress: "Đang khởi động lại",
  restart_failed: "Khởi động lại thất bại",
  rate_limited: "Chạm giới hạn khởi động (3 lần/30 phút)",
  needs_relogin: "Phiên hết hạn — cần quét QR lại",
  cooldown: "Đang chờ chống khởi động lặp",
  test_reset: "Đặt lại bộ đếm sau kiểm thử",
};

export function App() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabId>("overview");
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [draft, setDraft] = useState("");
  const [stage, setStage] = useState<"edit" | "preview">("edit");
  const [ack, setAck] = useState(false);
  const [sendNote, setSendNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [recent, setRecent] = useState<Target[]>(loadRecent);

  // Tìm kiếm + phân trang tăng dần cho tab Danh bạ và tab Nhóm
  const [query, setQuery] = useState("");
  const [groupQuery, setGroupQuery] = useState("");
  const [groupsShown, setGroupsShown] = useState(PAGE);
  const [friendsShown, setFriendsShown] = useState(PAGE);
  const [targetQuery, setTargetQuery] = useState("");
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [restartNote, setRestartNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Mục AI tự động (P3.9): thay đổi dẫn tới tổ hợp tự gửi (Auto ON + HITL
  // OFF) phải chờ hộp xác nhận riêng trước khi ghi; ghi chú kết quả ghi.
  const [pendingDanger, setPendingDanger] = useState<{ key: SettingKey; value: OnOff } | null>(null);
  const [settingsNote, setSettingsNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Mục ghim tải quá 12 giây thì hiện cảnh báo + nút thử lại (tải có giới hạn,
  // không treo ở chữ "Đang tải…" vô hạn như trước).
  const [pinnedSlow, setPinnedSlow] = useState(false);

  // ---- Đợt 2: trạng thái các công cụ adapter ----
  // Tab Hội thoại
  const [threadPick, setThreadPick] = useState<Target | null>(null);
  const [threadQuery, setThreadQuery] = useState("");
  const [histCount, setHistCount] = useState(30);
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const [rangeMsgs, setRangeMsgs] = useState<ThreadMessage[]>([]);
  const [rangeCursor, setRangeCursor] = useState<string | null>(null);
  const [rangeNote, setRangeNote] = useState<string | null>(null);
  const [histSearchQ, setHistSearchQ] = useState("");
  const [histSearchSender, setHistSearchSender] = useState("");
  // Tab Danh bạ — tìm bạn / hồ sơ
  const [nameQuery, setNameQuery] = useState("");
  const [phoneQuery, setPhoneQuery] = useState("");
  const [uidQuery, setUidQuery] = useState("");
  // Tab Nhóm — thông tin live
  const [liveGroupId, setLiveGroupId] = useState<string | null>(null);
  // Tab Gửi tin — sticker
  const [stickerKw, setStickerKw] = useState("");
  const [stickerSel, setStickerSel] = useState<number | null>(null);
  // Tab Tra cứu
  const [wsQuery, setWsQuery] = useState("");
  const [wrUrl, setWrUrl] = useState("");
  const [acadMode, setAcadMode] = useState<
    "search" | "cite" | "find_pdf" | "fulltext" | "journal"
  >("search");
  const [acadQuery, setAcadQuery] = useState("");
  const [acadDoi, setAcadDoi] = useState("");
  const [acadSource, setAcadSource] = useState<
    "pubmed" | "crossref" | "openalex" | "core" | "arxiv" | "europepmc"
  >("pubmed");
  const [acadStyle, setAcadStyle] = useState<
    "apa" | "ieee" | "vancouver" | "harvard" | "chicago" | "mla"
  >("apa");
  const [wxPlace, setWxPlace] = useState("");
  const [wxDays, setWxDays] = useState(3);
  const [fxAmount, setFxAmount] = useState("1");
  const [fxBase, setFxBase] = useState("USD");
  const [fxTarget, setFxTarget] = useState("VND");
  const [dictWord, setDictWord] = useState("");
  const [dictLang, setDictLang] = useState("en");
  const [speciesName, setSpeciesName] = useState("");

  useEffect(() => {
    setGroupsShown(PAGE);
  }, [groupQuery]);

  useEffect(() => {
    setFriendsShown(PAGE);
  }, [query]);

  const overview = useQuery({
    queryKey: ["overview"],
    queryFn: () => api.getOverview({}),
    refetchInterval: 4000,
  });
  const qr = useQuery({
    queryKey: ["qr"],
    queryFn: () => api.getQrState({}),
    refetchInterval: 4000,
  });

  const o = overview.data;
  const q = qr.data;
  const loggedIn =
    o?.sidecarStatus === "logged-in" || o?.health?.zalo.status === "logged-in" || q?.status === "logged-in";
  const name = accountName(o, q);
  const uid = accountUid(o, q);

  const directory = useQuery({
    queryKey: ["directory"],
    queryFn: () => api.listDirectory({}),
    enabled: loggedIn,
    // Danh bạ nặng (600+ nhóm, 1.300+ bạn): chỉ thử lại 1 lần để trạng thái
    // tải có giới hạn, không kẹt ở "đang tải" qua nhiều vòng thử lại mặc định.
    retry: 1,
  });
  // Mục ghim có đường tải NHẸ riêng (chỉ 1 lệnh pinned-threads + tra tên
  // song song ở máy chủ) — không chờ cả danh bạ như trước, nên không còn
  // kẹt ở "Đang tải từ sidecar…" khi danh bạ chậm.
  const pinnedLight = useQuery({
    queryKey: ["pinned"],
    queryFn: () => api.getPinnedThreads({}),
    enabled: loggedIn,
    retry: 1,
  });
  const members = useQuery({
    queryKey: ["members", expandedGroup],
    queryFn: () => api.getGroupMembers({ groupId: expandedGroup ?? "" }),
    enabled: loggedIn && expandedGroup !== null,
  });

  // Tab Insight — chỉ tải khi mở tab
  const [insightDays, setInsightDays] = useState<7 | 30>(7);
  const [healthHours, setHealthHours] = useState<24 | 168>(24);
  const onInsightTab = tab === "insight";
  const onHealthTab = tab === "health";
  const insights = useQuery({
    queryKey: ["insights", insightDays],
    queryFn: () => api.getInsights({ days: insightDays }),
    enabled: onInsightTab,
  });
  // Mục sức khỏe theo thời gian nằm ở tab Sức khỏe — chỉ tải khi mở tab đó
  const healthHistory = useQuery({
    queryKey: ["healthHistory", healthHours],
    queryFn: () => api.getHealthHistory({ hours: healthHours }),
    enabled: onHealthTab,
    refetchInterval: 30_000,
  });
  const updateCheck = useQuery({
    queryKey: ["updateCheck"],
    queryFn: () => api.getUpdateCheck({}),
    enabled: onHealthTab,
  });
  const telegramStatus = useQuery({
    queryKey: ["telegramStatus"],
    queryFn: () => api.getTelegramStatus({}),
    enabled: onHealthTab,
  });
  const insightSummary = useQuery({
    queryKey: ["insightSummary"],
    queryFn: () => api.getInsightSummary({}),
    enabled: onInsightTab,
  });

  // Mục AI tự động (P3.9) — chỉ tải khi mở mục đó. Trạng thái toggle hiển
  // thị LUÔN lấy từ dữ liệu này (đọc qua adapter), không tự đoán ở client.
  const onAutoTab = tab === "auto";
  const zaloSettings = useQuery({
    queryKey: ["zaloSettings"],
    queryFn: () => api.getZaloSettings({}),
    enabled: onAutoTab,
    retry: 1,
  });
  const setSettingsMut = useMutation({
    mutationFn: (s: { auto_ai_chat?: OnOff; hitl?: OnOff }) =>
      api.setZaloSettings({ settings: s }),
    onSuccess: (res) => {
      setPendingDanger(null);
      if (res.ok) {
        setSettingsNote({
          ok: true,
          text: "Đã lưu cài đặt — trạng thái hiển thị là giá trị đọc lại từ kho.",
        });
        queryClient.invalidateQueries({ queryKey: ["zaloSettings"] });
      } else {
        setSettingsNote({ ok: false, text: res.error ?? "Không lưu được cài đặt." });
      }
    },
    onError: (err) => {
      setPendingDanger(null);
      setSettingsNote({ ok: false, text: String(err) });
    },
  });

  // Gạt một toggle: chỉ gửi đúng key vừa đổi, chờ máy chủ ghi xong mới đổi
  // trạng thái hiển thị. Nếu tổ hợp đích là Auto ON + HITL OFF (tự gửi) thì
  // dừng ở hộp xác nhận P3.1 — chưa ghi gì cả. Tắt Auto hoặc bật lại HITL
  // thì ghi ngay, không cần xác nhận.
  const requestToggle = (key: SettingKey) => {
    const cur = zaloSettings.data;
    if (!cur || !cur.ok || setSettingsMut.isPending) return;
    const next: OnOff = cur.settings[key] === "on" ? "off" : "on";
    const merged = { ...cur.settings, [key]: next };
    setSettingsNote(null);
    if (merged.auto_ai_chat === "on" && merged.hitl === "off") {
      setPendingDanger({ key, value: next });
      return;
    }
    setSettingsMut.mutate(key === "auto_ai_chat" ? { auto_ai_chat: next } : { hitl: next });
  };

  const doRestart = useMutation({
    mutationFn: () => api.restartSidecar({}),
    onSuccess: (res) => {
      setConfirmRestart(false);
      if (res.ok) {
        setRestartNote({
          ok: true,
          text: "Đã gửi lệnh khởi động lại. Sidecar mất vài chục giây để lên lại — trạng thái ở trên sẽ tự cập nhật, listener tự nối lại, không cần quét QR.",
        });
        queryClient.invalidateQueries();
      } else {
        setRestartNote({ ok: false, text: res.error ?? "Khởi động lại thất bại." });
      }
    },
    onError: (err) => {
      setConfirmRestart(false);
      setRestartNote({ ok: false, text: String(err) });
    },
  });

  // ---- Đợt 2: mutations gọi 16 công cụ adapter (chỉ đọc) ----
  const histMut = useMutation({
    mutationFn: (v: { t: Target; count: number }) =>
      api.getThreadHistory({ threadId: v.t.id, threadType: v.t.type, count: v.count }),
  });
  const rangeMut = useMutation({
    mutationFn: (v: {
      t: Target;
      sinceMs?: number;
      untilMs?: number;
      cursor?: string;
      append: boolean;
    }) =>
      api.getHistoryRange({
        threadId: v.t.id,
        threadType: v.t.type,
        sinceMs: v.sinceMs,
        untilMs: v.untilMs,
        cursor: v.cursor,
        limit: 50,
      }),
    onSuccess: (res, v) => {
      if (res.ok) {
        setRangeMsgs((prev) => (v.append ? [...prev, ...res.messages] : res.messages));
        setRangeCursor(res.nextCursor);
        setRangeNote(null);
      } else {
        if (!v.append) setRangeMsgs([]);
        setRangeCursor(null);
        setRangeNote(res.error ?? "Không đọc được lịch sử theo khoảng thời gian.");
      }
    },
    onError: (err) => setRangeNote(String(err)),
  });
  const histSearchMut = useMutation({
    mutationFn: (v: { t: Target; query: string; sender: string }) =>
      api.searchThreadHistory({
        threadId: v.t.id,
        threadType: v.t.type,
        query: v.query || undefined,
        sender: v.sender || undefined,
        limit: 20,
      }),
  });
  const findNameMut = useMutation({
    mutationFn: (q: string) => api.findFriendByName({ query: q, limit: 10 }),
  });
  const findPhoneMut = useMutation({
    mutationFn: (p: string) => api.findUserByPhone({ phone: p }),
  });
  const profileMut = useMutation({
    mutationFn: (uid: string) => api.getUserProfile({ userId: uid }),
  });
  const profileFromNameMut = useMutation({
    mutationFn: (uid: string) => api.getUserProfile({ userId: uid }),
  });
  const groupInfoMut = useMutation({
    mutationFn: (gid: string) => api.getGroupInfoLive({ groupId: gid }),
  });
  const stickerSearchMut = useMutation({
    mutationFn: (kw: string) => api.searchStickers({ keyword: kw, limit: 12 }),
  });
  const stickerDetailMut = useMutation({
    mutationFn: (id: number) => api.getStickerDetail({ stickerId: id }),
  });
  const webSearchMut = useMutation({
    mutationFn: (q: string) => api.webSearch({ query: q, limit: 5 }),
  });
  const webReadMut = useMutation({
    mutationFn: (u: string) => api.webRead({ url: u }),
  });
  const acadMut = useMutation({
    mutationFn: () =>
      api.academicSearch({
        action: acadMode,
        query: acadQuery.trim() || undefined,
        doi: acadDoi.trim() || undefined,
        source: acadSource,
        limit: 5,
        style: acadStyle,
      }),
  });
  const weatherMut = useMutation({
    mutationFn: () => api.weather({ place: wxPlace.trim(), days: wxDays }),
  });
  const fxMut = useMutation({
    mutationFn: () =>
      api.exchangeRate({
        base: fxBase,
        target: fxTarget,
        amount: Number(fxAmount) || 1,
      }),
  });
  const dictMut = useMutation({
    mutationFn: () => api.dictionary({ word: dictWord.trim(), lang: dictLang }),
  });
  const speciesMut = useMutation({
    mutationFn: () => api.species({ name: speciesName.trim() }),
  });

  const startQr = useMutation({
    mutationFn: () => api.startQrLogin({}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["qr"] }),
  });
  const doLogout = useMutation({
    mutationFn: () => api.logout({}),
    onSuccess: () => {
      setConfirmLogout(false);
      setTarget(null);
      queryClient.invalidateQueries();
    },
  });

  function remember(t: Target) {
    setRecent((prev) => {
      const next = [t, ...prev.filter((x) => !(x.id === t.id && x.type === t.type))].slice(
        0,
        RECENT_MAX,
      );
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        /* trình duyệt chặn lưu — bỏ qua, danh sách vẫn dùng trong phiên */
      }
      return next;
    });
  }

  const send = useMutation({
    mutationFn: (t: Target & { text: string }) =>
      api.sendMessage({ threadId: t.id, threadType: t.type, text: t.text }),
    onSuccess: (res, vars) => {
      if (res.ok) {
        setSendNote({ ok: true, text: "Đã gửi tin qua sidecar." });
        setDraft("");
        setStage("edit");
        setAck(false);
        remember({ id: vars.id, type: vars.type, name: vars.name });
      } else {
        setSendNote({ ok: false, text: res.error ?? "Gửi thất bại." });
      }
    },
    onError: (err) => setSendNote({ ok: false, text: String(err) }),
  });

  function pickTarget(t: Target) {
    setTarget(t);
    setSendNote(null);
    setStage("edit");
    remember(t);
    setTab("send");
  }

  const statusLabel = !o
    ? "đang tải…"
    : !o.reachable
      ? "không gọi được sidecar"
      : loggedIn
        ? "đã đăng nhập"
        : o.sidecarStatus === "qr-pending"
          ? "đang chờ quét QR"
          : o.sidecarStatus === "scanned"
            ? "đã quét, đang đăng nhập"
            : "chưa đăng nhập";
  const dotColor = !o
    ? "var(--dim)"
    : !o.reachable
      ? "var(--danger)"
      : loggedIn
        ? "var(--ok)"
        : "var(--warn)";

  const dir = directory.data;

  // Danh sách ghim lấy từ đường tải nhẹ (pinnedLight) ngay khi có, danh bạ
  // đầy đủ (dir) về sau sẽ bổ sung tên dạng alias cho bạn bè. Trước đây mục
  // này chỉ đọc từ listDirectory nên bị cả danh bạ nặng kéo chậm theo.
  const pinnedTargets = useMemo<Target[]>(() => {
    const raw = dir?.pinned ?? pinnedLight.data?.pinned ?? [];
    const names: Record<string, string> = {
      ...(pinnedLight.data?.pinnedNames ?? {}),
      ...(dir?.pinnedNames ?? {}),
    };
    return raw
      .map((p) => {
        const [t, id] = p.split(":");
        // Tên do máy chủ tra qua /control/chat-info cho hội thoại ghim không
        // nằm trong bạn bè/nhóm (vd "My Documents") — ưu tiên sau tên danh bạ.
        const lookedUp = names[p];
        if (t === "1") {
          const g = dir?.groups.find((x) => x.id === id);
          if (g) return { id: g.id, type: 1 as const, name: g.name };
          return id && lookedUp ? { id, type: 1 as const, name: lookedUp } : null;
        }
        if (t === "0" && id) {
          const f = dir?.friends.find((x) => x.uid === id);
          return {
            id,
            type: 0 as const,
            name: f ? friendDisplayName(f) : (lookedUp ?? `Người ${id}`),
          };
        }
        return null;
      })
      .filter((x): x is Target => x !== null);
  }, [dir, pinnedLight.data]);

  // Trạng thái mục ghim ở tab Tổng quan: xong khi một trong hai đường tải đã
  // trả dữ liệu ghim (kể cả rỗng) hoặc đã báo lỗi rõ ràng.
  const pinnedSettled =
    pinnedTargets.length > 0 ||
    dir !== undefined ||
    pinnedLight.data !== undefined ||
    pinnedLight.isError;
  const pinnedPending = loggedIn && !pinnedSettled;
  const pinnedError: string | null =
    dir?.errors.pinned ??
    (pinnedLight.data && !pinnedLight.data.ok ? pinnedLight.data.error : null) ??
    (pinnedLight.isError ? String(pinnedLight.error) : null);

  useEffect(() => {
    if (!pinnedPending) {
      setPinnedSlow(false);
      return;
    }
    const timer = setTimeout(() => setPinnedSlow(true), 12_000);
    return () => clearTimeout(timer);
  }, [pinnedPending]);

  const nq = norm(query.trim());
  const gq = norm(groupQuery.trim());
  const filteredGroups = useMemo(
    () =>
      dir
        ? dir.groups.filter((g) => gq === "" || norm(`${g.name} ${g.id}`).includes(gq))
        : [],
    [dir, gq],
  );
  const filteredFriends = useMemo(
    () =>
      dir
        ? dir.friends.filter(
            (f) => nq === "" || friendNameMatches(f, nq) || norm(f.uid).includes(nq),
          )
        : [],
    [dir, nq],
  );
  const filteredRequests = useMemo(
    () =>
      dir
        ? dir.requests.filter((r) => nq === "" || norm(`${r.name} ${r.uid}`).includes(nq))
        : [],
    [dir, nq],
  );

  // Ứng viên chọn hội thoại ở tab Hội thoại — cùng cách tìm theo tên như
  // tab Gửi tin (khớp alias + tên hiển thị, không dấu).
  const thq = norm(threadQuery.trim());
  const threadCandidates = useMemo<Target[]>(() => {
    if (!dir || thq === "") return [];
    const out: Target[] = [];
    for (const g of dir.groups) {
      if (norm(g.name).includes(thq)) out.push({ id: g.id, type: 1, name: g.name });
      if (out.length >= PAGE) return out;
    }
    for (const f of dir.friends) {
      if (friendNameMatches(f, thq))
        out.push({ id: f.uid, type: 0, name: friendDisplayName(f) });
      if (out.length >= PAGE) return out;
    }
    return out;
  }, [dir, thq]);

  function pickThread(t: Target) {
    setThreadPick(t);
    setThreadQuery("");
    setRangeMsgs([]);
    setRangeCursor(null);
    setRangeNote(null);
  }

  const tq = norm(targetQuery.trim());
  const targetCandidates = useMemo<Target[]>(() => {
    if (!dir || tq === "") return [];
    const out: Target[] = [];
    for (const g of dir.groups) {
      if (norm(g.name).includes(tq)) out.push({ id: g.id, type: 1, name: g.name });
      if (out.length >= PAGE) return out;
    }
    for (const f of dir.friends) {
      if (friendNameMatches(f, tq))
        out.push({ id: f.uid, type: 0, name: friendDisplayName(f) });
      if (out.length >= PAGE) return out;
    }
    return out;
  }, [dir, tq]);

  const groupRow = (g: Group) => (
    <li key={g.id} className="rounded-lg bg-[var(--surface2)] p-3">
      <div className="flex items-center gap-2.5">
        <AvatarChip name={g.name} />
        <button
          type="button"
          aria-label={`Xem thành viên nhóm ${g.name}`}
          aria-expanded={expandedGroup === g.id}
          onClick={() => setExpandedGroup(expandedGroup === g.id ? null : g.id)}
          className="min-w-0 flex-1 text-left"
        >
          <span className="block break-words text-sm font-medium leading-snug text-[var(--text)]">
            {g.name}
          </span>
          <span className="mono block break-all text-xs text-[var(--dim)]">
            {g.members} thành viên · id {g.id}
          </span>
        </button>
        <button
          type="button"
          aria-label={`Chọn nhóm ${g.name} để gửi tin`}
          onClick={() => pickTarget({ id: g.id, type: 1, name: g.name })}
          className="shrink-0 rounded-lg border border-[var(--accent)] px-3 py-2.5 text-sm font-medium text-[var(--accent)]"
        >
          Gửi tin
        </button>
      </div>
      {expandedGroup === g.id && (
        <div className="mt-2 border-t border-[var(--border)] pt-2">
          {members.isPending ? (
            <p className="text-sm text-[var(--dim)]">Đang tải thành viên…</p>
          ) : members.data && !members.data.ok ? (
            <p className="text-sm text-[var(--danger)]">{members.data.error}</p>
          ) : members.data ? (
            <>
              <p className="mono mb-1 text-xs text-[var(--dim)]">
                tổng {members.data.total} · hiển thị {members.data.members.length}
              </p>
              <ul className="max-h-56 overflow-y-auto">
                {members.data.members.map((m) => (
                  <li key={m.id} className="py-1 text-sm text-[var(--text)]">
                    {m.displayName || m.id}
                    {members.data?.creatorId === m.id && (
                      <span className="ml-2 text-xs text-[var(--warn)]">trưởng nhóm</span>
                    )}
                    {members.data?.adminIds.includes(m.id) &&
                      members.data?.creatorId !== m.id && (
                        <span className="ml-2 text-xs text-[var(--dim)]">phó nhóm</span>
                      )}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <div className="mt-3 border-t border-[var(--border)] pt-2">
            <button
              type="button"
              aria-label={`Xem thông tin live của nhóm ${g.name}`}
              disabled={groupInfoMut.isPending && liveGroupId === g.id}
              onClick={() => {
                setLiveGroupId(g.id);
                groupInfoMut.mutate(g.id);
              }}
              className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)] disabled:opacity-50"
            >
              {groupInfoMut.isPending && liveGroupId === g.id
                ? "Đang đọc thông tin live…"
                : "Xem thông tin live của nhóm"}
            </button>
            {liveGroupId === g.id &&
              (groupInfoMut.isError ? (
                <p className="mt-2 text-sm text-[var(--danger)]">{String(groupInfoMut.error)}</p>
              ) : groupInfoMut.data && !groupInfoMut.data.ok ? (
                <p className="mt-2 text-sm text-[var(--danger)]">{groupInfoMut.data.error}</p>
              ) : groupInfoMut.data?.group ? (
                <div className="mt-2">
                  <Row label="Tên nhóm (live)">{groupInfoMut.data.group.name || "—"}</Row>
                  {groupInfoMut.data.group.desc ? (
                    <Row label="Mô tả">
                      <span className="whitespace-pre-wrap break-words">
                        {groupInfoMut.data.group.desc}
                      </span>
                    </Row>
                  ) : null}
                  <Row label="Số thành viên (live)">
                    <span className="mono">
                      {groupInfoMut.data.group.totalMember} / tối đa{" "}
                      {groupInfoMut.data.group.maxMember}
                    </span>
                  </Row>
                  <Row label="Trưởng nhóm">
                    <span className="mono">{groupInfoMut.data.group.creatorId || "—"}</span>
                  </Row>
                  <Row label="Phó nhóm">
                    <span className="mono">
                      {groupInfoMut.data.group.adminIds.length > 0
                        ? groupInfoMut.data.group.adminIds.join(", ")
                        : "không có"}
                    </span>
                  </Row>
                  <Row label="Ngày tạo nhóm">
                    {groupInfoMut.data.group.createdTime
                      ? fmtTime(groupInfoMut.data.group.createdTime)
                      : "—"}
                  </Row>
                  <Row label="Cần duyệt khi vào nhóm">
                    {groupInfoMut.data.group.settings.joinAppr ? "có" : "không"}
                  </Row>
                  <Row label="Thành viên mới xem lại được tin cũ">
                    {groupInfoMut.data.group.settings.enableMsgHistory ? "có" : "không"}
                  </Row>
                  <Row label="Khoá gửi tin">
                    {groupInfoMut.data.group.settings.lockSendMsg ? "đang khoá" : "không khoá"}
                  </Row>
                  <Row label="Khoá tạo bình chọn">
                    {groupInfoMut.data.group.settings.lockCreatePoll ? "đang khoá" : "không khoá"}
                  </Row>
                  <p className="mt-1 text-xs text-[var(--dim)]">
                    Thông tin đọc trực tiếp từ Zalo lúc bấm nút (khác danh sách đã tải ở trên) —
                    mã thành viên đầy đủ:{" "}
                    <span className="mono break-all">
                      {groupInfoMut.data.group.memberIds.join(", ") || "—"}
                    </span>
                  </p>
                </div>
              ) : null)}
          </div>
        </div>
      )}
    </li>
  );

  const friendRow = (f: Friend) => {
    const label = friendDisplayName(f);
    return (
      <li
        key={f.uid}
        className="flex items-center gap-2.5 rounded-lg bg-[var(--surface2)] px-3 py-2"
      >
        <AvatarChip name={label} />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm leading-snug text-[var(--text)]">{label}</span>
          <span className="mono block break-all text-xs text-[var(--dim)]">{f.uid}</span>
        </span>
        <button
          type="button"
          aria-label={`Chọn ${label} để gửi tin`}
          onClick={() => pickTarget({ id: f.uid, type: 0, name: label })}
          className="shrink-0 rounded-lg border border-[var(--accent)] px-3 py-2.5 text-sm font-medium text-[var(--accent)]"
        >
          Gửi tin
        </button>
      </li>
    );
  };

  const quickChips = (items: Target[], emptyText: string) =>
    items.length === 0 ? (
      emptyText ? (
        <p className="text-sm text-[var(--dim)]">{emptyText}</p>
      ) : null
    ) : (
      <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {items.map((t) => (
          <li key={`${t.type}:${t.id}`} className="min-w-0 sm:max-w-full">
            <button
              type="button"
              aria-label={`Gửi tin tới ${t.name}`}
              onClick={() => pickTarget(t)}
              className="flex w-full items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface2)] py-2 pl-2 pr-3 text-left sm:w-auto"
            >
              <AvatarChip name={t.name} />
              <span className="min-w-0">
                <span className="block break-words text-sm leading-snug text-[var(--text)]">
                  {t.name}
                </span>
                <span className="block text-xs text-[var(--dim)]">
                  {t.type === 1 ? "Nhóm" : "Cá nhân"}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    );

  const ins = insights.data;
  const maxPerDay = ins ? Math.max(1, ...ins.perDay.map((d) => d.total)) : 1;
  const hh: HealthHistory | undefined = healthHistory.data;
  const healthPointsDesc = hh ? [...hh.points].reverse() : [];
  const uc = updateCheck.data;
  const tg = telegramStatus.data;
  const sum = insightSummary.data;
  const zs: ZaloSettings | undefined = zaloSettings.data;

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />

      {/* Thanh trạng thái — dính trên cùng, không scroll theo nội dung.
          Tab đã chuyển xuống thanh cố định ở đáy màn hình. */}
      <div className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg)]">
        <div className="mx-auto w-full max-w-5xl px-4 pb-3 pt-3">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="inline-block h-3.5 w-3.5 shrink-0 rounded-full"
              style={{ backgroundColor: dotColor }}
            />
            <div className="min-w-0 flex-1">
              <p className="break-words text-base font-semibold leading-snug text-[var(--text)]">
                {statusLabel}
                {loggedIn && name ? (
                  <span className="font-normal text-[var(--dim)]"> · {name}</span>
                ) : null}
              </p>
              <p className="mono break-words text-xs leading-relaxed text-[var(--dim)]">
                sidecar 127.0.0.1:3872 · status={o?.sidecarStatus ?? "…"}
                {o?.health ? ` · health=${o.health.status}` : ""}
                {o?.health?.lastInboundAtMs ? ` · tin đến ${fmtClock(o.health.lastInboundAtMs)}` : ""}
              </p>
              <p className="mono break-words text-xs leading-relaxed text-[var(--dim)]">
                cổng 3872 (điều khiển) {o ? (o.host.port3872Listening ? "đang nghe" : "không nghe") : "…"}{" "}
                · cổng 3873 (cầu nối) {o ? (o.host.port3873Listening ? "đang nghe" : "không nghe") : "…"}
              </p>
            </div>
            <button
              type="button"
              aria-label="Làm mới trạng thái"
              onClick={() => {
                overview.refetch();
                qr.refetch();
                if (loggedIn) directory.refetch();
              }}
              className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]"
            >
              Làm mới
            </button>
          </div>

        </div>
      </div>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pb-28 pt-4">
        {o && !o.reachable && (
          <p className="rounded-[var(--radius)] border border-[var(--danger)] bg-[var(--surface)] p-3 text-sm text-[var(--danger)]">
            {o.error ?? "Không gọi được sidecar."} Kiểm tra sidecar còn chạy trên VM rồi bấm Làm mới.
          </p>
        )}

        {/* ============ TAB TỔNG QUAN ============ */}
        {tab === "overview" && (
          <>
            {!loggedIn ? (
              <Section title="Tài khoản Zalo — đăng nhập bằng QR">
                <p className="mb-3 text-sm text-[var(--dim)]">
                  Bot dùng <strong className="text-[var(--text)]">tài khoản Zalo cá nhân</strong> của
                  bạn. Quét mã bằng điện thoại đang đăng nhập tài khoản đó. Khi bot đang chạy, đừng mở
                  tab chat.zalo.me cùng tài khoản — hai bên sẽ đá nhau.
                </p>
                {q?.status === "qr-pending" && q.image ? (
                  <div className="flex flex-col items-center gap-3">
                    <img
                      src={q.image}
                      alt="Mã QR đăng nhập Zalo"
                      className="w-64 max-w-full rounded-lg bg-white p-2"
                    />
                    <p className="text-sm text-[var(--dim)]">
                      Mở Zalo trên điện thoại → quét mã này. Trang tự cập nhật khi quét xong.
                    </p>
                    <button
                      type="button"
                      onClick={() => startQr.mutate()}
                      disabled={startQr.isPending}
                      className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]"
                    >
                      Tạo lại mã QR
                    </button>
                  </div>
                ) : q?.status === "scanned" ? (
                  <p className="text-sm text-[var(--text)]">
                    Đã quét mã — xác nhận đăng nhập trên điện thoại, trang sẽ tự chuyển trạng thái.
                  </p>
                ) : (
                  <div className="flex flex-col items-start gap-2">
                    <button
                      type="button"
                      onClick={() => startQr.mutate()}
                      disabled={startQr.isPending}
                      className="rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {startQr.isPending ? "Đang tạo mã…" : "Tạo mã QR"}
                    </button>
                    {startQr.data && !startQr.data.ok && (
                      <p className="text-sm text-[var(--danger)]">{startQr.data.error}</p>
                    )}
                    {q?.error && <p className="text-sm text-[var(--danger)]">{q.error}</p>}
                  </div>
                )}
              </Section>
            ) : (
              <Section
                title="Tài khoản Zalo"
                right={
                  confirmLogout ? (
                    <span className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => doLogout.mutate()}
                        disabled={doLogout.isPending}
                        className="rounded-lg bg-[var(--danger)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                      >
                        {doLogout.isPending ? "Đang đăng xuất…" : "Xác nhận đăng xuất"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLogout(false)}
                        className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text)]"
                      >
                        Huỷ
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmLogout(true)}
                      className="rounded-lg border border-[var(--danger)] px-3 py-1.5 text-sm text-[var(--danger)]"
                    >
                      Đăng xuất
                    </button>
                  )
                }
              >
                <div className="grid gap-x-8 sm:grid-cols-2">
                  <Row label="Tên tài khoản">{name || "—"}</Row>
                  <Row label="UID">
                    <span className="mono">{uid || "—"}</span>
                  </Row>
                  <Row label="Listener">
                    {o?.health?.zalo.needsRelogin ? (
                      <span className="text-[var(--warn)]">phiên có vấn đề — cần đăng nhập lại</span>
                    ) : (
                      "đang nghe tin nhắn"
                    )}
                  </Row>
                  <Row label="Thời gian chạy sidecar">
                    <span className="mono">{o?.health ? fmtUptime(o.health.uptimeMs) : "—"}</span>
                  </Row>
                </div>
                {doLogout.data && !doLogout.data.ok && (
                  <p className="mt-2 text-sm text-[var(--danger)]">{doLogout.data.error}</p>
                )}
              </Section>
            )}

            {loggedIn && (
              <Section title="Truy cập nhanh">
                <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">
                  Hội thoại đã ghim trên Zalo
                </h3>
                {pinnedTargets.length > 0 ? (
                  quickChips(pinnedTargets, "Chưa ghim hội thoại nào.")
                ) : pinnedPending ? (
                  <div className="flex flex-col items-start gap-2">
                    <p className="text-sm text-[var(--dim)]">Đang tải từ sidecar…</p>
                    {pinnedSlow && (
                      <>
                        <p className="text-sm text-[var(--warn)]">
                          Tải đang lâu hơn bình thường — sidecar có thể vừa khởi động lại hoặc
                          đang bận. Bạn cứ để trang mở, mục này sẽ tự hiện khi tải xong, hoặc bấm
                          thử lại.
                        </p>
                        <button
                          type="button"
                          aria-label="Thử tải lại danh sách hội thoại đã ghim"
                          onClick={() => {
                            void pinnedLight.refetch();
                            void directory.refetch();
                          }}
                          className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]"
                        >
                          Thử tải lại mục ghim
                        </button>
                      </>
                    )}
                  </div>
                ) : pinnedError ? (
                  <div className="flex flex-col items-start gap-2">
                    <p className="text-sm text-[var(--danger)]">
                      Không lấy được danh sách đã ghim: {pinnedError}
                    </p>
                    <button
                      type="button"
                      aria-label="Thử lại lấy danh sách hội thoại đã ghim"
                      onClick={() => {
                        void pinnedLight.refetch();
                        void directory.refetch();
                      }}
                      className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]"
                    >
                      Thử lại
                    </button>
                  </div>
                ) : (
                  quickChips(pinnedTargets, "Chưa ghim hội thoại nào.")
                )}
                <h3 className="mb-2 mt-5 text-sm font-semibold text-[var(--text)]">
                  Vừa thao tác trong dashboard này
                </h3>
                {quickChips(
                  recent,
                  "Chưa có — khi bạn chọn một nhóm hoặc một người để gửi tin, họ sẽ hiện ở đây để mở lại nhanh.",
                )}
                <p className="mt-3 text-xs text-[var(--dim)]">
                  Zalo không cung cấp qua sidecar mốc hoạt động gần nhất của từng hội thoại, nên mục
                  này chỉ gồm hội thoại đã ghim và những nơi bạn vừa thao tác ngay trong dashboard.
                </p>
              </Section>
            )}

            <Section title="Trạng thái tổng quan">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Stat
                  label="Tin nhắn trong kho (SQLite)"
                  value={o?.health ? o.health.database.messageCount : "—"}
                />
                <Stat
                  label="Dòng nhật ký kiểm toán"
                  value={o?.health ? o.health.database.auditCount : "—"}
                />
                <Stat
                  label="Client cầu nối đang gắn"
                  value={o?.health ? o.health.bridgeClients : "—"}
                />
                <Stat label="Tin đến gần nhất" value={fmtTime(o?.health?.lastInboundAtMs ?? null)} />
                <Stat label="Tin đi gần nhất" value={fmtTime(o?.health?.lastOutboundAtMs ?? null)} />
                <Stat
                  label="RAM trống / tổng"
                  value={o ? `${o.host.ramFreeMb} / ${o.host.ramTotalMb} MB` : "—"}
                />
                <Stat
                  label="Cổng đang nghe"
                  value={
                    o
                      ? `3872 ${o.host.port3872Listening ? "có" : "không"} · 3873 ${o.host.port3873Listening ? "có" : "không"}`
                      : "—"
                  }
                />
              </div>
              {o?.health?.lastError && (
                <p className="mt-3 text-sm">
                  <span className="text-[var(--dim)]">Lỗi gần nhất: </span>
                  <span className="text-[var(--danger)]">{o.health.lastError}</span>
                </p>
              )}
              {o?.health && (
                <div className="mt-3 rounded-lg bg-[var(--surface2)] p-3">
                  <HealthExplainer
                    healthStatus={o.health.status}
                    bridgeClients={o.health.bridgeClients}
                    listenerOk={loggedIn && !o.health.zalo.needsRelogin}
                  />
                </div>
              )}
            </Section>
          </>
        )}

        {/* ============ TAB DANH BẠ ============ */}
        {tab === "contacts" && (
          <Section
            title="Danh bạ — bạn bè & lời mời"
            right={
              loggedIn ? (
                <button
                  type="button"
                  aria-label="Làm mới danh bạ"
                  onClick={() => directory.refetch()}
                  className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]"
                >
                  Làm mới
                </button>
              ) : undefined
            }
          >
            {!loggedIn ? (
              <p className="text-sm text-[var(--dim)]">
                Đăng nhập Zalo ở mục Tổng quan để xem danh bạ.
              </p>
            ) : directory.isPending ? (
              <p className="text-sm text-[var(--dim)]">Đang tải từ sidecar…</p>
            ) : dir ? (
              <div className="flex flex-col gap-4">
                <div className="rounded-lg border border-[var(--border)] p-3">
                  <p className="text-sm font-medium text-[var(--text)]">
                    Tìm người bằng username Zalo
                  </p>
                  <p className="mt-1 text-sm text-[var(--warn)]">
                    Đang lỗi phía Zalo, tạm chưa dùng được — lỗi này nằm ở Zalo, không phải ở
                    dashboard. Khi Zalo sửa xong sẽ mở lại ở đây. Trong lúc chờ, hãy tìm theo
                    tên ở ô dưới.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      disabled
                      aria-label="Nhập username Zalo để tìm người (đang lỗi phía Zalo, tạm chưa dùng được)"
                      placeholder="Nhập username…"
                      className="min-w-0 flex-1 cursor-not-allowed rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--dim)] opacity-60"
                    />
                    <button
                      type="button"
                      disabled
                      aria-label="Tìm bằng username — đang lỗi phía Zalo, tạm chưa dùng được"
                      className="shrink-0 cursor-not-allowed rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm font-medium text-[var(--dim)] opacity-60"
                    >
                      Tìm
                    </button>
                  </div>
                </div>

                <div className="rounded-lg border border-[var(--border)] p-3">
                  <h3 className="text-sm font-semibold text-[var(--text)]">
                    Tìm bạn theo tên (qua máy chủ Zalo)
                  </h3>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Khác ô tìm trong danh sách dưới (chỉ lọc danh sách đã tải): ô này nhờ sidecar
                    tra trong toàn bộ danh sách bạn bè, khớp cả tên gợi nhớ lẫn tên hiển thị Zalo,
                    gõ không dấu cũng được.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="search"
                      aria-label="Nhập tên để tìm bạn qua máy chủ Zalo"
                      value={nameQuery}
                      onChange={(e) => setNameQuery(e.target.value)}
                      placeholder="Nhập một phần tên…"
                      className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    />
                    <button
                      type="button"
                      aria-label="Tìm bạn theo tên qua máy chủ Zalo"
                      disabled={nameQuery.trim() === "" || findNameMut.isPending}
                      onClick={() => findNameMut.mutate(nameQuery.trim())}
                      className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                    >
                      {findNameMut.isPending ? "Đang tìm…" : "Tìm"}
                    </button>
                  </div>
                  {findNameMut.isError ? (
                    <p className="mt-2 text-sm text-[var(--danger)]">{String(findNameMut.error)}</p>
                  ) : findNameMut.data && !findNameMut.data.ok ? (
                    <p className="mt-2 text-sm text-[var(--danger)]">{findNameMut.data.error}</p>
                  ) : findNameMut.data ? (
                    <div className="mt-3">
                      <p className="mb-2 text-xs text-[var(--dim)]">
                        {findNameMut.data.matchedTotal} người khớp trong{" "}
                        {findNameMut.data.totalFriends} bạn bè
                        {findNameMut.data.matchedTotal > findNameMut.data.matches.length
                          ? ` — hiện ${findNameMut.data.matches.length} người đầu`
                          : ""}
                        .
                      </p>
                      {findNameMut.data.matches.length === 0 ? (
                        <p className="text-sm text-[var(--dim)]">
                          Không có bạn bè nào khớp tên này.
                        </p>
                      ) : (
                        <ul className="flex flex-col gap-1">
                          {findNameMut.data.matches.map((m) => {
                            const label =
                              m.name && m.zaloName && norm(m.name) !== norm(m.zaloName)
                                ? `${m.name} (${m.zaloName})`
                                : m.name || m.zaloName || m.uid;
                            return (
                              <li
                                key={m.uid}
                                className="rounded-lg bg-[var(--surface2)] px-3 py-2"
                              >
                                <div className="flex items-center gap-2.5">
                                  <AvatarChip name={label} />
                                  <span className="min-w-0 flex-1">
                                    <span className="block break-words text-sm leading-snug text-[var(--text)]">
                                      {label}
                                    </span>
                                    <span className="mono block break-all text-xs text-[var(--dim)]">
                                      {m.uid} · khớp{" "}
                                      {m.matched === "alias"
                                        ? "tên gợi nhớ"
                                        : m.matched === "display"
                                          ? "tên hiển thị"
                                          : "cả hai tên"}
                                    </span>
                                  </span>
                                </div>
                                <div className="mt-2 flex gap-2">
                                  <button
                                    type="button"
                                    aria-label={`Xem hồ sơ của ${label}`}
                                    onClick={() => profileFromNameMut.mutate(m.uid)}
                                    className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]"
                                  >
                                    Xem hồ sơ
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Chọn ${label} để gửi tin`}
                                    onClick={() =>
                                      pickTarget({ id: m.uid, type: 0, name: label })
                                    }
                                    className="rounded-lg border border-[var(--accent)] px-3 py-2 text-sm font-medium text-[var(--accent)]"
                                  >
                                    Gửi tin
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      {profileFromNameMut.isPending ? (
                        <p className="mt-2 text-sm text-[var(--dim)]">Đang đọc hồ sơ…</p>
                      ) : profileFromNameMut.isError ? (
                        <p className="mt-2 text-sm text-[var(--danger)]">
                          {String(profileFromNameMut.error)}
                        </p>
                      ) : profileFromNameMut.data && !profileFromNameMut.data.ok ? (
                        <p className="mt-2 text-sm text-[var(--danger)]">
                          {profileFromNameMut.data.error}
                        </p>
                      ) : profileFromNameMut.data?.profile ? (
                        <div className="mt-2">
                          <ProfileCard
                            profile={profileFromNameMut.data.profile}
                            onSend={(p) =>
                              pickTarget({
                                id: p.uid,
                                type: 0,
                                name: p.displayName || p.zaloName || p.uid,
                              })
                            }
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="rounded-lg border border-[var(--border)] p-3">
                  <h3 className="text-sm font-semibold text-[var(--text)]">
                    Tìm người theo số điện thoại
                  </h3>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Tra một người dùng Zalo bằng số điện thoại (qua cầu nối của sidecar, chỉ tài
                    khoản của bạn mới gọi được). Hồ sơ hiện ở dạng rút gọn — không hiện số điện
                    thoại của người được tra.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="tel"
                      aria-label="Nhập số điện thoại để tìm người trên Zalo"
                      value={phoneQuery}
                      onChange={(e) => setPhoneQuery(e.target.value)}
                      placeholder="Ví dụ: 0912345678 hoặc +84912345678"
                      className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    />
                    <button
                      type="button"
                      aria-label="Tìm người theo số điện thoại"
                      disabled={!/^\+?\d{5,15}$/.test(phoneQuery.trim()) || findPhoneMut.isPending}
                      onClick={() => findPhoneMut.mutate(phoneQuery.trim())}
                      className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                    >
                      {findPhoneMut.isPending ? "Đang tìm…" : "Tìm"}
                    </button>
                  </div>
                  {findPhoneMut.isError ? (
                    <p className="mt-2 text-sm text-[var(--danger)]">{String(findPhoneMut.error)}</p>
                  ) : findPhoneMut.data && !findPhoneMut.data.ok ? (
                    <p className="mt-2 text-sm text-[var(--danger)]">{findPhoneMut.data.error}</p>
                  ) : findPhoneMut.data?.profile ? (
                    <div className="mt-3">
                      <ProfileCard
                        profile={findPhoneMut.data.profile}
                        onSend={(p) =>
                          pickTarget({
                            id: p.uid,
                            type: 0,
                            name: p.displayName || p.zaloName || p.uid,
                          })
                        }
                      />
                    </div>
                  ) : findPhoneMut.data ? (
                    <p className="mt-2 text-sm text-[var(--dim)]">
                      Không đọc được hồ sơ từ kết quả tìm này.
                    </p>
                  ) : null}
                </div>

                <div className="rounded-lg border border-[var(--border)] p-3">
                  <h3 className="text-sm font-semibold text-[var(--text)]">
                    Xem hồ sơ theo UID
                  </h3>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Dán UID của một người (lấy từ danh sách bạn bè hoặc kết quả tìm ở trên) để xem
                    hồ sơ rút gọn: tên, username, trạng thái, có phải bạn bè hay không.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Nhập UID để xem hồ sơ"
                      value={uidQuery}
                      onChange={(e) => setUidQuery(e.target.value)}
                      placeholder="Nhập UID (chỉ gồm chữ số)…"
                      className="mono min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    />
                    <button
                      type="button"
                      aria-label="Xem hồ sơ theo UID"
                      disabled={!/^\d+$/.test(uidQuery.trim()) || profileMut.isPending}
                      onClick={() => profileMut.mutate(uidQuery.trim())}
                      className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                    >
                      {profileMut.isPending ? "Đang đọc…" : "Xem"}
                    </button>
                  </div>
                  {profileMut.isError ? (
                    <p className="mt-2 text-sm text-[var(--danger)]">{String(profileMut.error)}</p>
                  ) : profileMut.data && !profileMut.data.ok ? (
                    <p className="mt-2 text-sm text-[var(--danger)]">{profileMut.data.error}</p>
                  ) : profileMut.data?.profile ? (
                    <div className="mt-3">
                      <ProfileCard
                        profile={profileMut.data.profile}
                        onSend={(p) =>
                          pickTarget({
                            id: p.uid,
                            type: 0,
                            name: p.displayName || p.zaloName || p.uid,
                          })
                        }
                      />
                    </div>
                  ) : profileMut.data ? (
                    <p className="mt-2 text-sm text-[var(--dim)]">
                      Không tìm thấy hồ sơ cho UID này.
                    </p>
                  ) : null}
                </div>

                <label className="block">
                  <span className="sr-only">Tìm bạn bè theo tên hoặc mã số</span>
                  <input
                    type="search"
                    aria-label="Tìm bạn bè theo tên gợi nhớ, tên hiển thị Zalo hoặc mã số"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm theo tên gợi nhớ, tên Zalo hoặc mã số — gõ không dấu cũng được…"
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                  />
                </label>

                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">
                    Bạn bè ({filteredFriends.length}
                    {nq ? ` khớp trong ${dir.friends.length}` : ""})
                  </h3>
                  {dir.errors.friends ? (
                    <p className="text-sm text-[var(--danger)]">
                      Không lấy được danh sách bạn bè: {dir.errors.friends} Các phần khác của
                      danh bạ vẫn hiện bình thường.
                    </p>
                  ) : filteredFriends.length === 0 ? (
                    <p className="text-sm text-[var(--dim)]">
                      {nq ? "Không có bạn bè nào khớp từ khoá." : "Chưa có bạn bè nào."}
                    </p>
                  ) : (
                    <>
                      <ul className="flex flex-col gap-1">
                        {filteredFriends.slice(0, friendsShown).map(friendRow)}
                      </ul>
                      {filteredFriends.length > friendsShown && (
                        <button
                          type="button"
                          aria-label="Xem thêm bạn bè"
                          onClick={() => setFriendsShown((v) => v + PAGE)}
                          className="mt-2 w-full rounded-lg border border-[var(--border)] py-2.5 text-sm text-[var(--text)]"
                        >
                          Xem thêm bạn bè (còn {filteredFriends.length - friendsShown})
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">
                    Lời mời kết bạn ({filteredRequests.length})
                  </h3>
                  {dir.errors.requests ? (
                    <p className="text-sm text-[var(--danger)]">
                      Không lấy được lời mời kết bạn: {dir.errors.requests}
                    </p>
                  ) : filteredRequests.length === 0 ? (
                    <p className="text-sm text-[var(--dim)]">Không có lời mời nào.</p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {filteredRequests.map((r) => (
                        <li key={r.uid} className="rounded-lg bg-[var(--surface2)] px-3 py-2 text-sm">
                          <span className="break-words text-[var(--text)]">{r.name || r.uid}</span>
                          {r.message && (
                            <span className="block break-words text-[var(--dim)]">“{r.message}”</span>
                          )}
                          {r.at ? (
                            <span className="mono block text-xs text-[var(--dim)]">
                              {fmtTime(r.at)}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-xs text-[var(--dim)]">
                    Dashboard chỉ xem lời mời — trả lời kết bạn làm trực tiếp trong ứng dụng Zalo.
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[var(--danger)]">
                Không gọi được sidecar để lấy danh bạ: {String(directory.error ?? "lỗi không rõ")}
                {" "}— bấm Làm mới để thử lại.
              </p>
            )}
          </Section>
        )}

        {/* ============ TAB NHÓM ============ */}
        {tab === "groups" && (
          <Section
            title="Nhóm"
            right={
              loggedIn ? (
                <button
                  type="button"
                  aria-label="Làm mới danh sách nhóm"
                  onClick={() => directory.refetch()}
                  className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]"
                >
                  Làm mới
                </button>
              ) : undefined
            }
          >
            {!loggedIn ? (
              <p className="text-sm text-[var(--dim)]">
                Đăng nhập Zalo ở mục Tổng quan để xem danh sách nhóm.
              </p>
            ) : directory.isPending ? (
              <p className="text-sm text-[var(--dim)]">Đang tải từ sidecar…</p>
            ) : dir ? (
              <div className="flex flex-col gap-4">
                <label className="block">
                  <span className="sr-only">Tìm nhóm theo tên hoặc mã số</span>
                  <input
                    type="search"
                    aria-label="Tìm nhóm theo tên hoặc mã số"
                    value={groupQuery}
                    onChange={(e) => setGroupQuery(e.target.value)}
                    placeholder="Tìm theo tên nhóm hoặc mã số…"
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                  />
                </label>

                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">
                    Tất cả nhóm ({filteredGroups.length}
                    {gq ? ` khớp trong ${dir.groups.length}` : ""})
                  </h3>
                  {dir.errors.groups ? (
                    <p className="text-sm text-[var(--danger)]">
                      Không lấy được danh sách nhóm: {dir.errors.groups} Các phần khác (bạn bè,
                      lời mời, đã ghim) vẫn hiện bình thường.
                    </p>
                  ) : filteredGroups.length === 0 ? (
                    <p className="text-sm text-[var(--dim)]">
                      {gq ? "Không có nhóm nào khớp từ khoá." : "Chưa có nhóm nào."}
                    </p>
                  ) : (
                    <>
                      <ul className="flex flex-col gap-2">
                        {filteredGroups.slice(0, groupsShown).map(groupRow)}
                      </ul>
                      {filteredGroups.length > groupsShown && (
                        <button
                          type="button"
                          aria-label="Xem thêm nhóm"
                          onClick={() => setGroupsShown((v) => v + PAGE)}
                          className="mt-2 w-full rounded-lg border border-[var(--border)] py-2.5 text-sm text-[var(--text)]"
                        >
                          Xem thêm nhóm (còn {filteredGroups.length - groupsShown})
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">
                    Nhóm đã ghim trên Zalo ({pinnedTargets.filter((t) => t.type === 1).length})
                  </h3>
                  {dir.errors.pinned ? (
                    <p className="text-sm text-[var(--danger)]">
                      Không lấy được danh sách đã ghim: {dir.errors.pinned}
                    </p>
                  ) : (
                    quickChips(
                      pinnedTargets.filter((t) => t.type === 1),
                      "Chưa ghim nhóm nào.",
                    )
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-[var(--danger)]">
                Không gọi được sidecar để lấy danh sách nhóm: {String(directory.error ?? "lỗi không rõ")}
                {" "}— bấm Làm mới để thử lại.
              </p>
            )}
          </Section>
        )}

        {/* ============ TAB HỘI THOẠI ============ */}
        {tab === "threads" && (
          <>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Quay lại mục Thêm"
                onClick={() => setTab("more")}
                className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-medium text-[var(--text)]"
              >
                ← Thêm
              </button>
              <p className="text-base font-semibold text-[var(--text)]">Hội thoại</p>
            </div>
            <Section title="Chọn hội thoại">
              {!loggedIn ? (
                <p className="text-sm text-[var(--dim)]">
                  Đăng nhập Zalo ở mục Tổng quan để đọc lịch sử hội thoại.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {threadPick ? (
                    <p className="text-sm text-[var(--text)]">
                      Đang xem:{" "}
                      <strong>
                        {threadPick.type === 1 ? "Nhóm" : "Cá nhân"} · {threadPick.name}
                      </strong>{" "}
                      <span className="mono text-xs text-[var(--dim)]">({threadPick.id})</span>{" "}
                      <button
                        type="button"
                        onClick={() => setThreadPick(null)}
                        className="ml-1 text-sm text-[var(--accent)] underline"
                      >
                        đổi
                      </button>
                    </p>
                  ) : (
                    <p className="text-sm text-[var(--dim)]">
                      Chưa chọn hội thoại — tìm theo tên ở dưới, hoặc bấm “Gửi tin” ở tab Danh
                      bạ / Nhóm rồi quay lại đây cũng được. Cả ba công cụ bên dưới đều đọc từ kho
                      tin đã lưu trên máy này, không gọi Zalo trực tiếp.
                    </p>
                  )}
                  <label className="block">
                    <span className="sr-only">Tìm hội thoại theo tên</span>
                    <input
                      type="search"
                      aria-label="Tìm hội thoại theo tên gợi nhớ hoặc tên hiển thị Zalo"
                      value={threadQuery}
                      onChange={(e) => setThreadQuery(e.target.value)}
                      placeholder="Tìm nhóm hoặc người theo tên — gõ không dấu cũng được…"
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    />
                  </label>
                  {threadQuery.trim() !== "" &&
                    (threadCandidates.length === 0 ? (
                      <p className="text-sm text-[var(--dim)]">
                        Không tìm thấy hội thoại nào khớp từ khoá.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {threadCandidates.map((t) => (
                          <li key={`${t.type}:${t.id}`}>
                            <button
                              type="button"
                              aria-label={`Chọn hội thoại ${t.name}`}
                              onClick={() => pickThread(t)}
                              className="flex w-full items-center gap-2.5 rounded-lg bg-[var(--surface2)] px-3 py-2 text-left"
                            >
                              <AvatarChip name={t.name} />
                              <span className="min-w-0 flex-1 break-words text-sm leading-snug text-[var(--text)]">
                                {t.name}
                              </span>
                              <span className="shrink-0 text-xs text-[var(--dim)]">
                                {t.type === 1 ? "Nhóm" : "Cá nhân"}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ))}
                  {pinnedTargets.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-xs text-[var(--dim)]">
                        Hội thoại đã ghim trên Zalo
                      </p>
                      <ul className="flex flex-col gap-1">
                        {pinnedTargets.map((t) => (
                          <li key={`${t.type}:${t.id}`}>
                            <button
                              type="button"
                              aria-label={`Chọn hội thoại đã ghim ${t.name}`}
                              onClick={() => pickThread(t)}
                              className="flex w-full items-center gap-2.5 rounded-lg bg-[var(--surface2)] px-3 py-2 text-left"
                            >
                              <AvatarChip name={t.name} />
                              <span className="min-w-0 flex-1 break-words text-sm leading-snug text-[var(--text)]">
                                {t.name}
                              </span>
                              <span className="shrink-0 text-xs text-[var(--dim)]">
                                {t.type === 1 ? "Nhóm" : "Cá nhân"}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </Section>

            {loggedIn && (
              <>
                <Section title="Đọc tin gần nhất">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="text-sm text-[var(--dim)]">Số tin:</span>
                    <span className="flex gap-1.5" role="group" aria-label="Chọn số tin gần nhất">
                      {[10, 30, 50, 100].map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Đọc ${c} tin gần nhất`}
                          aria-pressed={histCount === c}
                          onClick={() => setHistCount(c)}
                          className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                            histCount === c
                              ? "bg-[var(--accent)] text-white"
                              : "border border-[var(--border)] text-[var(--dim)]"
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </span>
                    <button
                      type="button"
                      disabled={!threadPick || histMut.isPending}
                      onClick={() =>
                        threadPick && histMut.mutate({ t: threadPick, count: histCount })
                      }
                      className="rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                    >
                      {histMut.isPending ? "Đang đọc…" : "Đọc tin gần nhất"}
                    </button>
                  </div>
                  {!threadPick ? (
                    <p className="text-sm text-[var(--dim)]">Chọn một hội thoại ở mục trên trước.</p>
                  ) : histMut.isError ? (
                    <p className="text-sm text-[var(--danger)]">{String(histMut.error)}</p>
                  ) : histMut.data && !histMut.data.ok ? (
                    <p className="text-sm text-[var(--danger)]">{histMut.data.error}</p>
                  ) : histMut.data ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-xs text-[var(--dim)]">
                        {histMut.data.count} tin gần nhất của {threadPick.name}
                        {histMut.data.backfillStatus
                          ? ` · trạng thái kéo tin cũ (backfill): ${histMut.data.backfillStatus}`
                          : ""}
                      </p>
                      <MessageList messages={histMut.data.messages} />
                    </div>
                  ) : (
                    <p className="text-sm text-[var(--dim)]">
                      Bấm “Đọc tin gần nhất” để xem {histCount} tin mới nhất của hội thoại đã
                      chọn.
                    </p>
                  )}
                </Section>

                <Section title="Lịch sử theo khoảng thời gian">
                  <div className="mb-3 grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-1 block text-sm text-[var(--dim)]">Từ ngày</span>
                      <input
                        type="date"
                        aria-label="Từ ngày"
                        value={rangeFrom}
                        onChange={(e) => setRangeFrom(e.target.value)}
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sm text-[var(--dim)]">Đến ngày</span>
                      <input
                        type="date"
                        aria-label="Đến ngày"
                        value={rangeTo}
                        onChange={(e) => setRangeTo(e.target.value)}
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                      />
                    </label>
                  </div>
                  <p className="mb-3 text-xs text-[var(--dim)]">
                    Để trống cả hai ô = đọc từ đầu kho tin. Mỗi lần đọc tối đa 50 tin, cũ trước
                    mới sau; còn nữa thì bấm “Xem tiếp”.
                  </p>
                  <button
                    type="button"
                    disabled={!threadPick || rangeMut.isPending}
                    onClick={() =>
                      threadPick &&
                      rangeMut.mutate({
                        t: threadPick,
                        sinceMs: rangeFrom
                          ? new Date(`${rangeFrom}T00:00:00+07:00`).getTime()
                          : undefined,
                        untilMs: rangeTo
                          ? new Date(`${rangeTo}T23:59:59+07:00`).getTime()
                          : undefined,
                        append: false,
                      })
                    }
                    className="rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    {rangeMut.isPending ? "Đang đọc…" : "Đọc theo khoảng thời gian"}
                  </button>
                  {rangeNote && (
                    <p className="mt-3 text-sm text-[var(--danger)]">{rangeNote}</p>
                  )}
                  {rangeMsgs.length > 0 && (
                    <div className="mt-3 flex flex-col gap-2">
                      <p className="text-xs text-[var(--dim)]">
                        Đã đọc {rangeMsgs.length} tin của {threadPick?.name}
                      </p>
                      <MessageList messages={rangeMsgs} />
                      {rangeCursor && (
                        <button
                          type="button"
                          disabled={!threadPick || rangeMut.isPending}
                          onClick={() =>
                            threadPick &&
                            rangeMut.mutate({
                              t: threadPick,
                              sinceMs: rangeFrom
                                ? new Date(`${rangeFrom}T00:00:00+07:00`).getTime()
                                : undefined,
                              untilMs: rangeTo
                                ? new Date(`${rangeTo}T23:59:59+07:00`).getTime()
                                : undefined,
                              cursor: rangeCursor,
                              append: true,
                            })
                          }
                          className="w-full rounded-lg border border-[var(--border)] py-2.5 text-sm text-[var(--text)] disabled:opacity-40"
                        >
                          {rangeMut.isPending ? "Đang đọc tiếp…" : "Xem tiếp 50 tin"}
                        </button>
                      )}
                    </div>
                  )}
                </Section>

                <Section title="Tìm trong lịch sử hội thoại">
                  <div className="mb-3 flex flex-col gap-2">
                    <label className="block">
                      <span className="mb-1 block text-sm text-[var(--dim)]">
                        Từ khoá trong nội dung tin
                      </span>
                      <input
                        type="search"
                        aria-label="Từ khoá tìm trong nội dung tin"
                        value={histSearchQ}
                        onChange={(e) => setHistSearchQ(e.target.value)}
                        placeholder="Ví dụ: kiểm thử, báo cáo… (gõ không dấu cũng khớp)"
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-sm text-[var(--dim)]">
                        Lọc theo tên người gửi (không bắt buộc)
                      </span>
                      <input
                        type="search"
                        aria-label="Lọc theo tên người gửi"
                        value={histSearchSender}
                        onChange={(e) => setHistSearchSender(e.target.value)}
                        placeholder="Một phần tên cũng được…"
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={
                        !threadPick ||
                        histSearchMut.isPending ||
                        (histSearchQ.trim() === "" && histSearchSender.trim() === "")
                      }
                      onClick={() =>
                        threadPick &&
                        histSearchMut.mutate({
                          t: threadPick,
                          query: histSearchQ.trim(),
                          sender: histSearchSender.trim(),
                        })
                      }
                      className="self-start rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                    >
                      {histSearchMut.isPending ? "Đang tìm…" : "Tìm tin"}
                    </button>
                  </div>
                  {!threadPick ? (
                    <p className="text-sm text-[var(--dim)]">Chọn một hội thoại ở mục trên trước.</p>
                  ) : histSearchMut.isError ? (
                    <p className="text-sm text-[var(--danger)]">{String(histSearchMut.error)}</p>
                  ) : histSearchMut.data && !histSearchMut.data.ok ? (
                    <p className="text-sm text-[var(--danger)]">{histSearchMut.data.error}</p>
                  ) : histSearchMut.data ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-xs text-[var(--dim)]">
                        Tìm thấy {histSearchMut.data.count} tin (đã quét{" "}
                        {histSearchMut.data.scanned} tin trong kho
                        {histSearchMut.data.truncated
                          ? " — kho quá lớn nên chỉ quét một phần tin gần nhất"
                          : ""}
                        ).
                      </p>
                      <MessageList messages={histSearchMut.data.messages} />
                    </div>
                  ) : (
                    <p className="text-sm text-[var(--dim)]">
                      Nhập từ khoá hoặc tên người gửi rồi bấm “Tìm tin”. Chỉ tìm trong hội thoại
                      đã chọn, tối đa 20 tin khớp mới nhất.
                    </p>
                  )}
                </Section>
              </>
            )}
          </>
        )}

        {/* ============ TAB GỬI TIN ============ */}
        {tab === "send" && (
          <>
          <Section title="Gửi tin">
            <p className="mb-3 rounded-lg border border-[var(--warn)] p-3 text-sm text-[var(--warn)]">
              Nhóm và nội dung tin kiểm thử chưa được duyệt riêng (mục Q4 còn mở). Dashboard chỉ gửi
              đúng tin bạn nhập khi bạn bấm nút gửi — không gửi thử vào nhóm chưa được duyệt.
            </p>
            {!loggedIn ? (
              <p className="text-sm text-[var(--dim)]">
                Đăng nhập Zalo ở mục Tổng quan rồi chọn một nhóm hoặc một người để gửi.
              </p>
            ) : stage === "edit" ? (
              <div className="flex flex-col gap-3">
                <div>
                  <span className="mb-1 block text-sm text-[var(--dim)]">Gửi tới</span>
                  {target ? (
                    <p className="text-sm text-[var(--text)]">
                      {target.type === 1 ? "Nhóm" : "Cá nhân"}: <strong>{target.name}</strong>{" "}
                      <span className="mono text-xs text-[var(--dim)]">({target.id})</span>{" "}
                      <button
                        type="button"
                        onClick={() => setTarget(null)}
                        className="ml-1 text-sm text-[var(--accent)] underline"
                      >
                        đổi
                      </button>
                    </p>
                  ) : (
                    <p className="text-sm text-[var(--dim)]">
                      Chưa chọn — tìm ở dưới, chọn trong mục “Vừa thao tác”, hoặc bấm “Gửi tin” ở mục
                      Hội thoại.
                    </p>
                  )}
                  <label className="mt-2 block">
                    <span className="sr-only">Tìm người hoặc nhóm để gửi tin</span>
                    <input
                      type="search"
                      aria-label="Tìm người hoặc nhóm để gửi tin theo tên gợi nhớ hoặc tên hiển thị Zalo"
                      value={targetQuery}
                      onChange={(e) => setTargetQuery(e.target.value)}
                      placeholder="Tìm theo tên gợi nhớ hoặc tên Zalo — gõ không dấu cũng được…"
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    />
                  </label>
                  <p className="mt-1.5 text-xs text-[var(--dim)]">
                    Tìm khớp cả tên gợi nhớ bạn đặt trong Zalo lẫn tên hiển thị của người đó,
                    không phân biệt dấu và hoa/thường. Khi hai tên khác nhau, kết quả hiện cả
                    hai dạng “Tên gợi nhớ (Tên Zalo)”.
                  </p>
                  {targetQuery.trim() !== "" &&
                    (targetCandidates.length === 0 ? (
                      <p className="mt-2 text-sm text-[var(--dim)]">
                        Không tìm thấy ai khớp từ khoá.
                      </p>
                    ) : (
                      <ul className="mt-2 flex flex-col gap-1">
                        {targetCandidates.map((t) => (
                          <li key={`${t.type}:${t.id}`}>
                            <button
                              type="button"
                              aria-label={`Chọn ${t.name} làm nơi gửi`}
                              onClick={() => {
                                setTarget(t);
                                remember(t);
                                setTargetQuery("");
                                setSendNote(null);
                              }}
                              className="flex w-full items-center gap-2.5 rounded-lg bg-[var(--surface2)] px-3 py-2 text-left"
                            >
                              <AvatarChip name={t.name} />
                              <span className="min-w-0 flex-1 break-words text-sm leading-snug text-[var(--text)]">
                                {t.name}
                              </span>
                              <span className="shrink-0 text-xs text-[var(--dim)]">
                                {t.type === 1 ? "Nhóm" : "Cá nhân"}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ))}
                  {recent.length > 0 && (
                    <div className="mt-3">
                      <p className="mb-1.5 text-xs text-[var(--dim)]">
                        Vừa thao tác trong dashboard này
                      </p>
                      {quickChips(recent, "")}
                    </div>
                  )}
                </div>
                <label className="block">
                  <span className="mb-1 block text-sm text-[var(--dim)]">
                    Nội dung (tối đa 2000 ký tự)
                  </span>
                  <textarea
                    aria-label="Nội dung tin nhắn"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={2000}
                    rows={4}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] p-3 text-sm text-[var(--text)]"
                    placeholder="Nhập nội dung tin…"
                  />
                </label>
                <div className="flex items-center justify-between">
                  <span className="mono text-xs text-[var(--dim)]">{draft.length}/2000</span>
                  <button
                    type="button"
                    disabled={!target || draft.trim().length === 0}
                    onClick={() => {
                      setStage("preview");
                      setAck(false);
                      setSendNote(null);
                    }}
                    className="rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    Xem trước
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="rounded-lg bg-[var(--surface2)] p-3">
                  <p className="mb-1 text-xs text-[var(--dim)]">
                    Gửi tới {target?.type === 1 ? "nhóm" : "cá nhân"} {target?.name} ({target?.id})
                  </p>
                  <p className="whitespace-pre-wrap text-sm text-[var(--text)]">{draft}</p>
                </div>
                <label className="flex items-start gap-2 text-sm text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={ack}
                    onChange={(e) => setAck(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  Tôi xác nhận gửi đúng tin này tới đúng nơi đã chọn.
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!ack || !target || send.isPending}
                    onClick={() => target && send.mutate({ ...target, text: draft.trim() })}
                    className="rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    {send.isPending ? "Đang gửi…" : "Gửi tin"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStage("edit")}
                    className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--text)]"
                  >
                    Quay lại sửa
                  </button>
                </div>
              </div>
            )}
            {sendNote && (
              <p
                className={`mt-3 text-sm ${sendNote.ok ? "text-[var(--ok)]" : "text-[var(--danger)]"}`}
              >
                {sendNote.text}
              </p>
            )}
          </Section>

          <Section title="Tìm sticker — chỉ tìm và xem, chưa gửi được">
            <p className="mb-3 text-sm leading-relaxed text-[var(--dim)]">
              Tìm sticker Zalo theo từ khoá và xem chi tiết từng sticker (ảnh, số khung hình,
              thời lượng). Dashboard hiện <strong className="text-[var(--text)]">chỉ gửi được tin
              chữ</strong> — chưa có nút gửi sticker, mục này để tra cứu và xem trước.
            </p>
            {!loggedIn ? (
              <p className="text-sm text-[var(--dim)]">
                Đăng nhập Zalo ở mục Tổng quan để tìm sticker.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex gap-2">
                  <input
                    type="search"
                    aria-label="Nhập từ khoá tìm sticker"
                    value={stickerKw}
                    onChange={(e) => setStickerKw(e.target.value)}
                    placeholder="Ví dụ: ok, vui, cảm ơn…"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                  />
                  <button
                    type="button"
                    aria-label="Tìm sticker theo từ khoá"
                    disabled={stickerKw.trim() === "" || stickerSearchMut.isPending}
                    onClick={() => {
                      setStickerSel(null);
                      stickerSearchMut.mutate(stickerKw.trim());
                    }}
                    className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                  >
                    {stickerSearchMut.isPending ? "Đang tìm…" : "Tìm"}
                  </button>
                </div>
                {stickerSearchMut.isError ? (
                  <p className="text-sm text-[var(--danger)]">{String(stickerSearchMut.error)}</p>
                ) : stickerSearchMut.data && !stickerSearchMut.data.ok ? (
                  <p className="text-sm text-[var(--danger)]">{stickerSearchMut.data.error}</p>
                ) : stickerSearchMut.data ? (
                  stickerSearchMut.data.stickers.length === 0 ? (
                    <p className="text-sm text-[var(--dim)]">
                      Không tìm thấy sticker nào cho từ khoá này.
                    </p>
                  ) : (
                    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {stickerSearchMut.data.stickers.map((s) => (
                        <li key={s.stickerId}>
                          <button
                            type="button"
                            aria-label={`Xem chi tiết sticker ${s.stickerId}`}
                            aria-pressed={stickerSel === s.stickerId}
                            onClick={() => {
                              setStickerSel(s.stickerId);
                              stickerDetailMut.mutate(s.stickerId);
                            }}
                            className={`w-full rounded-lg px-2 py-2.5 text-center ${
                              stickerSel === s.stickerId
                                ? "bg-[var(--accent)] text-white"
                                : "bg-[var(--surface2)] text-[var(--text)]"
                            }`}
                          >
                            <span className="mono block text-sm font-medium">{s.stickerId}</span>
                            <span
                              className={`block text-xs ${
                                stickerSel === s.stickerId ? "text-white" : "text-[var(--dim)]"
                              }`}
                            >
                              bộ {s.cateId}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )
                ) : null}
                {stickerSel !== null &&
                  (stickerDetailMut.isPending ? (
                    <p className="text-sm text-[var(--dim)]">Đang đọc chi tiết sticker…</p>
                  ) : stickerDetailMut.isError ? (
                    <p className="text-sm text-[var(--danger)]">
                      {String(stickerDetailMut.error)}
                    </p>
                  ) : stickerDetailMut.data && !stickerDetailMut.data.ok ? (
                    <p className="text-sm text-[var(--danger)]">{stickerDetailMut.data.error}</p>
                  ) : stickerDetailMut.data?.detail ? (
                    <div className="flex flex-col gap-3 rounded-lg bg-[var(--surface2)] p-3 sm:flex-row">
                      {stickerDetailMut.data.detail.stickerUrl ? (
                        <img
                          src={stickerDetailMut.data.detail.stickerUrl}
                          alt={`Sticker ${stickerDetailMut.data.detail.id}`}
                          className="h-32 w-32 shrink-0 rounded-lg bg-white object-contain p-1"
                          loading="lazy"
                        />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <Row label="Mã sticker">
                          <span className="mono">{stickerDetailMut.data.detail.id}</span>
                        </Row>
                        <Row label="Bộ sticker">
                          <span className="mono">{stickerDetailMut.data.detail.cateId}</span>
                        </Row>
                        <Row label="Số khung hình">
                          <span className="mono">{stickerDetailMut.data.detail.totalFrames}</span>
                        </Row>
                        <Row label="Thời lượng">
                          <span className="mono">{stickerDetailMut.data.detail.duration} ms</span>
                        </Row>
                        {stickerDetailMut.data.detail.stickerSpriteUrl ? (
                          <p className="mt-1 break-all text-xs text-[var(--dim)]">
                            Ảnh dãy khung hình: {stickerDetailMut.data.detail.stickerSpriteUrl}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ) : null)}
              </div>
            )}
          </Section>

          <Section title="Các cách gửi khác — chưa mở">
            <p className="mb-3 text-sm leading-relaxed text-[var(--dim)]">
              Bốn cách gửi dưới đây đã có sẵn trong hệ thống nhưng đang{" "}
              <strong className="text-[var(--text)]">tắt</strong>. Mỗi cách cần bạn duyệt riêng
              mới mở được, nên nút hiện rõ trạng thái chưa mở và không bấm được — dashboard này
              hiện chỉ gửi được tin chữ ở mục trên.
            </p>
            <ul className="flex flex-col gap-2">
              {DISABLED_SEND_TOOLS.map((t) => (
                <DisabledToolRow key={t.name} name={t.name} desc={t.desc} />
              ))}
            </ul>
          </Section>
          </>
        )}

        {/* ============ TAB TRA CỨU ============ */}
        {tab === "lookup" && (
          <>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Quay lại mục Thêm"
                onClick={() => setTab("more")}
                className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-medium text-[var(--text)]"
              >
                ← Thêm
              </button>
              <p className="text-base font-semibold text-[var(--text)]">Tra cứu</p>
            </div>
            <Section title="Tìm kiếm web">
              <div className="flex gap-2">
                <input
                  type="search"
                  aria-label="Nhập từ khoá tìm kiếm web"
                  value={wsQuery}
                  onChange={(e) => setWsQuery(e.target.value)}
                  placeholder="Tìm thông tin trên web…"
                  className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                />
                <button
                  type="button"
                  aria-label="Tìm kiếm web"
                  disabled={wsQuery.trim() === "" || webSearchMut.isPending}
                  onClick={() => webSearchMut.mutate(wsQuery.trim())}
                  className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                >
                  {webSearchMut.isPending ? "Đang tìm…" : "Tìm"}
                </button>
              </div>
              {webSearchMut.isError ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{String(webSearchMut.error)}</p>
              ) : webSearchMut.data && !webSearchMut.data.ok ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{webSearchMut.data.error}</p>
              ) : webSearchMut.data ? (
                <div className="mt-3">
                  {webSearchMut.data.source && (
                    <p className="mb-2 text-xs text-[var(--dim)]">
                      Nguồn tìm: {webSearchMut.data.source}
                    </p>
                  )}
                  {webSearchMut.data.note && (
                    <p className="text-sm text-[var(--dim)]">{webSearchMut.data.note}</p>
                  )}
                  <ul className="flex flex-col gap-2">
                    {webSearchMut.data.results.map((r) => (
                      <li key={r.url} className="rounded-lg bg-[var(--surface2)] px-3 py-2">
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noreferrer"
                          className="break-words text-sm font-medium text-[var(--accent)] underline"
                        >
                          {r.title || r.url}
                        </a>
                        <span className="block break-all text-xs text-[var(--dim)]">{r.url}</span>
                        {r.snippet && (
                          <span className="mt-0.5 block break-words text-sm text-[var(--text)]">
                            {r.snippet}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Section>

            <Section title="Đọc một trang web">
              <div className="flex gap-2">
                <input
                  type="url"
                  aria-label="Nhập địa chỉ trang web cần đọc"
                  value={wrUrl}
                  onChange={(e) => setWrUrl(e.target.value)}
                  placeholder="https://…"
                  className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                />
                <button
                  type="button"
                  aria-label="Đọc trang web"
                  disabled={wrUrl.trim() === "" || webReadMut.isPending}
                  onClick={() => webReadMut.mutate(wrUrl.trim())}
                  className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                >
                  {webReadMut.isPending ? "Đang đọc…" : "Đọc"}
                </button>
              </div>
              <p className="mt-2 text-xs text-[var(--dim)]">
                Chỉ đọc trang công cộng (http/https); địa chỉ nội bộ và IP riêng bị chặn. Nội
                dung cắt ở 8.000 ký tự đầu.
              </p>
              {webReadMut.isError ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{String(webReadMut.error)}</p>
              ) : webReadMut.data && !webReadMut.data.ok ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{webReadMut.data.error}</p>
              ) : webReadMut.data ? (
                <div className="mt-3 flex flex-col gap-2">
                  {webReadMut.data.pages.map((p) => (
                    <div key={p.url} className="rounded-lg bg-[var(--surface2)] p-3">
                      <p className="mb-1 break-all text-xs text-[var(--dim)]">{p.url}</p>
                      {p.error ? (
                        <p className="text-sm text-[var(--danger)]">{p.error}</p>
                      ) : (
                        <>
                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text)]">
                            {p.text}
                          </p>
                          {p.truncated && (
                            <p className="mt-1 text-xs text-[var(--warn)]">
                              Trang dài hơn 8.000 ký tự — chỉ hiện phần đầu.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              ) : null}
            </Section>

            <Section title="Tra cứu học thuật">
              <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Chọn kiểu tra cứu học thuật">
                {(
                  [
                    ["search", "Tìm bài báo"],
                    ["cite", "Trích dẫn theo DOI"],
                    ["find_pdf", "Tìm PDF mở"],
                    ["fulltext", "Đọc toàn văn PMC"],
                    ["journal", "Tra tạp chí"],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    aria-label={`Kiểu tra cứu: ${label}`}
                    aria-pressed={acadMode === m}
                    onClick={() => setAcadMode(m)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                      acadMode === m
                        ? "bg-[var(--accent)] text-white"
                        : "border border-[var(--border)] text-[var(--dim)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                {acadMode !== "cite" && acadMode !== "find_pdf" && (
                  <label className="block">
                    <span className="mb-1 block text-sm text-[var(--dim)]">
                      {acadMode === "journal"
                        ? "ISSN hoặc tên tạp chí"
                        : acadMode === "fulltext"
                          ? "Mã PMC (nếu có — hoặc nhập DOI ở ô dưới)"
                          : "Từ khoá (tiếng Anh cho kết quả tốt nhất)"}
                    </span>
                    <input
                      type="text"
                      aria-label="Từ khoá tra cứu học thuật"
                      value={acadQuery}
                      onChange={(e) => setAcadQuery(e.target.value)}
                      placeholder={
                        acadMode === "journal"
                          ? "Ví dụ: 1996-1073 hoặc Energies"
                          : acadMode === "fulltext"
                            ? "Ví dụ: PMC1234567"
                            : "Ví dụ: vitamin D supplementation"
                      }
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    />
                  </label>
                )}
                {(acadMode === "cite" || acadMode === "find_pdf" || acadMode === "fulltext") && (
                  <label className="block">
                    <span className="mb-1 block text-sm text-[var(--dim)]">DOI</span>
                    <input
                      type="text"
                      aria-label="Nhập DOI"
                      value={acadDoi}
                      onChange={(e) => setAcadDoi(e.target.value)}
                      placeholder="Ví dụ: 10.1136/bmj.l4673"
                      className="mono w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    />
                  </label>
                )}
                {acadMode === "search" && (
                  <label className="block">
                    <span className="mb-1 block text-sm text-[var(--dim)]">Nguồn dữ liệu</span>
                    <select
                      aria-label="Chọn nguồn dữ liệu học thuật"
                      value={acadSource}
                      onChange={(e) => setAcadSource(e.target.value as typeof acadSource)}
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    >
                      <option value="pubmed">PubMed (y sinh)</option>
                      <option value="crossref">Crossref</option>
                      <option value="openalex">OpenAlex</option>
                      <option value="core">CORE</option>
                      <option value="arxiv">arXiv</option>
                      <option value="europepmc">Europe PMC</option>
                    </select>
                  </label>
                )}
                {acadMode === "cite" && (
                  <label className="block">
                    <span className="mb-1 block text-sm text-[var(--dim)]">Kiểu trích dẫn</span>
                    <select
                      aria-label="Chọn kiểu trích dẫn"
                      value={acadStyle}
                      onChange={(e) => setAcadStyle(e.target.value as typeof acadStyle)}
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    >
                      <option value="apa">APA</option>
                      <option value="ieee">IEEE</option>
                      <option value="vancouver">Vancouver</option>
                      <option value="harvard">Harvard</option>
                      <option value="chicago">Chicago</option>
                      <option value="mla">MLA</option>
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  aria-label="Chạy tra cứu học thuật"
                  disabled={acadMut.isPending}
                  onClick={() => acadMut.mutate()}
                  className="self-start rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                >
                  {acadMut.isPending ? "Đang tra…" : "Tra cứu"}
                </button>
              </div>
              {acadMut.isError ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{String(acadMut.error)}</p>
              ) : acadMut.data && !acadMut.data.ok ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{acadMut.data.error}</p>
              ) : acadMut.data ? (
                <div className="mt-3 flex flex-col gap-2">
                  {acadMut.data.citation && (
                    <p className="rounded-lg bg-[var(--surface2)] p-3 text-sm leading-relaxed text-[var(--text)]">
                      {acadMut.data.citation}
                    </p>
                  )}
                  {acadMut.data.mode === "find_pdf" && (
                    <>
                      <p className="text-sm text-[var(--dim)]">
                        Trạng thái truy cập mở: {acadMut.data.openAccess ?? "không rõ"}
                        {acadMut.data.links.length === 0
                          ? " — không tìm thấy bản PDF/đường đọc mở nào."
                          : ""}
                      </p>
                      <ul className="flex flex-col gap-1">
                        {acadMut.data.links.map((l) => (
                          <li key={l.url} className="rounded-lg bg-[var(--surface2)] px-3 py-2">
                            <a
                              href={l.url}
                              target="_blank"
                              rel="noreferrer"
                              className="break-all text-sm text-[var(--accent)] underline"
                            >
                              {l.url}
                            </a>
                            <span className="block text-xs text-[var(--dim)]">
                              {l.isPdf ? "PDF" : "Trang đọc"} · {l.host || "không rõ nguồn"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {acadMut.data.fulltext && (
                    <div className="rounded-lg bg-[var(--surface2)] p-3">
                      <p className="text-sm font-medium text-[var(--text)]">
                        {acadMut.data.fulltext.title ?? acadMut.data.fulltext.pmcid}
                      </p>
                      <p className="mono mb-2 text-xs text-[var(--dim)]">
                        {acadMut.data.fulltext.pmcid}
                        {acadMut.data.fulltext.url ? ` · ${acadMut.data.fulltext.url}` : ""}
                      </p>
                      <p className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text)]">
                        {acadMut.data.fulltext.text}
                      </p>
                      {acadMut.data.fulltext.truncated && (
                        <p className="mt-1 text-xs text-[var(--warn)]">
                          Toàn văn dài hơn giới hạn hiển thị — chỉ hiện phần đầu.
                        </p>
                      )}
                    </div>
                  )}
                  {acadMut.data.journals.length > 0 && (
                    <ul className="flex flex-col gap-2">
                      {acadMut.data.journals.map((j, i) => (
                        <JournalCard key={i} journal={j} />
                      ))}
                    </ul>
                  )}
                  {acadMut.data.mode === "search" && (
                    <>
                      {acadMut.data.source && (
                        <p className="text-xs text-[var(--dim)]">
                          Nguồn: {acadMut.data.source}
                        </p>
                      )}
                      {acadMut.data.results.length === 0 ? (
                        <p className="text-sm text-[var(--dim)]">
                          Không có bài nào khớp — thử từ khoá tiếng Anh khác, ngắn hơn.
                        </p>
                      ) : (
                        <ul className="flex flex-col gap-2">
                          {acadMut.data.results.map((r, i) => (
                            <li
                              key={r.doi ?? r.url ?? i}
                              className="rounded-lg bg-[var(--surface2)] px-3 py-2"
                            >
                              {r.url ? (
                                <a
                                  href={r.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="break-words text-sm font-medium text-[var(--accent)] underline"
                                >
                                  {r.title || r.url}
                                </a>
                              ) : (
                                <p className="break-words text-sm font-medium text-[var(--text)]">
                                  {r.title}
                                </p>
                              )}
                              <p className="mt-0.5 text-xs text-[var(--dim)]">
                                {r.authors.join(", ")}
                                {r.venue ? ` · ${r.venue}` : ""}
                                {r.year ? ` · ${r.year}` : ""}
                                {r.citedBy != null ? ` · được trích dẫn ${r.citedBy} lần` : ""}
                                {r.doi ? ` · DOI ${r.doi}` : ""}
                              </p>
                              {r.abstract && (
                                <details className="mt-1">
                                  <summary className="cursor-pointer text-sm text-[var(--accent)]">
                                    Đọc tóm tắt
                                  </summary>
                                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text)]">
                                    {r.abstract}
                                  </p>
                                </details>
                              )}
                              {r.pdf && (
                                <a
                                  href={r.pdf}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-0.5 block break-all text-xs text-[var(--accent)] underline"
                                >
                                  Bản PDF mở: {r.pdf}
                                </a>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              ) : null}
            </Section>

            <Section title="Thời tiết">
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Nhập địa điểm xem thời tiết"
                  value={wxPlace}
                  onChange={(e) => setWxPlace(e.target.value)}
                  placeholder="Ví dụ: Hà Nội, Đà Lạt…"
                  className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                />
                <select
                  aria-label="Chọn số ngày dự báo thời tiết"
                  value={wxDays}
                  onChange={(e) => setWxDays(Number(e.target.value))}
                  className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-2 py-2.5 text-sm text-[var(--text)]"
                >
                  {[1, 3, 5, 7].map((d) => (
                    <option key={d} value={d}>
                      {d} ngày
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="Xem thời tiết"
                  disabled={wxPlace.trim() === "" || weatherMut.isPending}
                  onClick={() => weatherMut.mutate()}
                  className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                >
                  {weatherMut.isPending ? "Đang tra…" : "Xem"}
                </button>
              </div>
              {weatherMut.isError ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{String(weatherMut.error)}</p>
              ) : weatherMut.data && !weatherMut.data.ok ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{weatherMut.data.error}</p>
              ) : weatherMut.data ? (
                <div className="mt-3 flex flex-col gap-3">
                  <p className="text-sm font-medium text-[var(--text)]">{weatherMut.data.place}</p>
                  {weatherMut.data.now && (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <Stat label="Hiện tại" value={weatherMut.data.now.sky} />
                      <Stat
                        label="Nhiệt độ"
                        value={`${weatherMut.data.now.tempC ?? "—"}°C (cảm giác ${weatherMut.data.now.feelsLikeC ?? "—"}°C)`}
                      />
                      <Stat label="Độ ẩm" value={`${weatherMut.data.now.humidityPct ?? "—"}%`} />
                      <Stat label="Mưa" value={`${weatherMut.data.now.rainMm ?? "—"} mm`} />
                      <Stat label="Gió" value={`${weatherMut.data.now.windKmh ?? "—"} km/h`} />
                      <Stat label="Giờ đo" value={weatherMut.data.now.time.replace("T", " ")} />
                    </div>
                  )}
                  <ul className="flex flex-col gap-1">
                    {weatherMut.data.forecast.map((d) => (
                      <li
                        key={d.date}
                        className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-[var(--surface2)] px-3 py-2 text-sm"
                      >
                        <span className="mono text-[var(--text)]">{d.date}</span>
                        <span className="text-[var(--text)]">{d.sky}</span>
                        <span className="mono text-[var(--dim)]">
                          {d.minC ?? "—"}–{d.maxC ?? "—"}°C
                        </span>
                        <span className="text-xs text-[var(--dim)]">
                          mưa {d.rainChancePct ?? "—"}% · {d.rainMm ?? "—"} mm · UV{" "}
                          {d.uvMax ?? "—"}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {weatherMut.data.source && (
                    <p className="text-xs text-[var(--dim)]">Nguồn: {weatherMut.data.source}</p>
                  )}
                </div>
              ) : null}
            </Section>

            <Section title="Quy đổi tiền tệ">
              <div className="flex flex-col gap-2">
                <label className="block">
                  <span className="mb-1 block text-sm text-[var(--dim)]">Số tiền</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    aria-label="Nhập số tiền cần quy đổi"
                    value={fxAmount}
                    onChange={(e) => setFxAmount(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-sm text-[var(--dim)]">Từ</span>
                    <select
                      aria-label="Chọn đồng tiền gốc"
                      value={fxBase}
                      onChange={(e) => setFxBase(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-sm text-[var(--dim)]">Sang</span>
                    <select
                      aria-label="Chọn đồng tiền đích"
                      value={fxTarget}
                      onChange={(e) => setFxTarget(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <button
                  type="button"
                  aria-label="Quy đổi tiền tệ"
                  disabled={fxMut.isPending || !(Number(fxAmount) > 0)}
                  onClick={() => fxMut.mutate()}
                  className="self-start rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                >
                  {fxMut.isPending ? "Đang đổi…" : "Quy đổi"}
                </button>
              </div>
              {fxMut.isError ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{String(fxMut.error)}</p>
              ) : fxMut.data && !fxMut.data.ok ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{fxMut.data.error}</p>
              ) : fxMut.data ? (
                <div className="mt-3 rounded-lg bg-[var(--surface2)] p-3">
                  <p className="text-lg font-semibold text-[var(--text)]">
                    {fmtNum(fxMut.data.amount)} {fxMut.data.base} ={" "}
                    {fxMut.data.result != null ? fmtNum(fxMut.data.result) : "—"}{" "}
                    {fxMut.data.target}
                  </p>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Tỷ giá: 1 {fxMut.data.base} ={" "}
                    {fxMut.data.rate != null ? fmtNum(fxMut.data.rate) : "—"} {fxMut.data.target}
                    {fxMut.data.date ? ` · ngày ${fxMut.data.date}` : ""}
                    {fxMut.data.source ? ` · ${fxMut.data.source}` : ""}
                  </p>
                </div>
              ) : null}
            </Section>

            <Section title="Từ điển">
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Nhập từ cần tra từ điển"
                  value={dictWord}
                  onChange={(e) => setDictWord(e.target.value)}
                  placeholder="Nhập một từ hoặc cụm ngắn…"
                  className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                />
                <select
                  aria-label="Chọn ngôn ngữ từ điển"
                  value={dictLang}
                  onChange={(e) => setDictLang(e.target.value)}
                  className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-2 py-2.5 text-sm text-[var(--text)]"
                >
                  <option value="en">Tiếng Anh</option>
                  <option value="vi">Tiếng Việt</option>
                  <option value="fr">Tiếng Pháp</option>
                  <option value="de">Tiếng Đức</option>
                </select>
                <button
                  type="button"
                  aria-label="Tra từ điển"
                  disabled={dictWord.trim() === "" || dictMut.isPending}
                  onClick={() => dictMut.mutate()}
                  className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                >
                  {dictMut.isPending ? "Đang tra…" : "Tra"}
                </button>
              </div>
              {dictMut.isError ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{String(dictMut.error)}</p>
              ) : dictMut.data && !dictMut.data.ok ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{dictMut.data.error}</p>
              ) : dictMut.data ? (
                <div className="mt-3 flex flex-col gap-2">
                  <p className="text-sm text-[var(--text)]">
                    <strong>{dictMut.data.word}</strong>
                    {dictMut.data.phonetic.length > 0 && (
                      <span className="mono ml-2 text-[var(--dim)]">
                        {dictMut.data.phonetic.join(" · ")}
                      </span>
                    )}
                    {dictMut.data.audio && (
                      <a
                        href={dictMut.data.audio}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 text-[var(--accent)] underline"
                      >
                        Nghe phát âm
                      </a>
                    )}
                  </p>
                  {dictMut.data.meanings.map((m, i) => (
                    <div key={i} className="rounded-lg bg-[var(--surface2)] px-3 py-2">
                      <p className="text-xs font-semibold uppercase text-[var(--dim)]">
                        {m.partOfSpeech}
                      </p>
                      <ul className="mt-1 flex flex-col gap-1">
                        {m.definitions.map((d, j) => (
                          <li key={j} className="text-sm text-[var(--text)]">
                            {d.definition}
                            {d.example && (
                              <span className="block text-[var(--dim)]">
                                Ví dụ: {d.example}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                      {m.synonyms.length > 0 && (
                        <p className="mt-1 text-xs text-[var(--dim)]">
                          Đồng nghĩa: {m.synonyms.join(", ")}
                        </p>
                      )}
                      {m.antonyms.length > 0 && (
                        <p className="text-xs text-[var(--dim)]">
                          Trái nghĩa: {m.antonyms.join(", ")}
                        </p>
                      )}
                    </div>
                  ))}
                  {dictMut.data.source && (
                    <p className="text-xs text-[var(--dim)]">Nguồn: {dictMut.data.source}</p>
                  )}
                </div>
              ) : null}
            </Section>

            <Section title="Tra cứu loài">
              <p className="mb-3 text-sm text-[var(--dim)]">
                Tra bằng tên khoa học hoặc tên tiếng Anh cho kết quả tốt nhất — nguồn dữ liệu gần
                như không hiểu tên tiếng Việt.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Nhập tên loài cần tra"
                  value={speciesName}
                  onChange={(e) => setSpeciesName(e.target.value)}
                  placeholder="Ví dụ: Nelumbo nucifera, lotus…"
                  className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5 text-sm text-[var(--text)]"
                />
                <button
                  type="button"
                  aria-label="Tra cứu loài"
                  disabled={speciesName.trim() === "" || speciesMut.isPending}
                  onClick={() => speciesMut.mutate()}
                  className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                >
                  {speciesMut.isPending ? "Đang tra…" : "Tra"}
                </button>
              </div>
              {speciesMut.isError ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{String(speciesMut.error)}</p>
              ) : speciesMut.data && !speciesMut.data.ok ? (
                <p className="mt-3 text-sm text-[var(--danger)]">{speciesMut.data.error}</p>
              ) : speciesMut.data ? (
                <div className="mt-3 flex flex-col gap-3">
                  <div className="flex flex-col gap-3 sm:flex-row">
                    {speciesMut.data.photo && (
                      <figure className="shrink-0">
                        <img
                          src={speciesMut.data.photo}
                          alt={speciesMut.data.scientificName ?? "Ảnh loài"}
                          className="h-36 w-36 rounded-lg object-cover"
                          loading="lazy"
                        />
                        {speciesMut.data.photoCredit && (
                          <figcaption className="mt-1 max-w-36 break-words text-[11px] leading-snug text-[var(--dim)]">
                            {speciesMut.data.photoCredit}
                          </figcaption>
                        )}
                      </figure>
                    )}
                    <div className="min-w-0 flex-1">
                      <Row label="Tên khoa học">
                        <em>{speciesMut.data.scientificName ?? "—"}</em>
                      </Row>
                      <Row label="Tên thường gọi">
                        {speciesMut.data.commonName ?? "—"}
                      </Row>
                      <Row label="Bậc phân loại">{speciesMut.data.rank ?? "—"}</Row>
                      <Row label="Số quan sát ghi nhận">
                        <span className="mono">
                          {speciesMut.data.observations != null
                            ? fmtNum(speciesMut.data.observations)
                            : "—"}
                        </span>
                      </Row>
                      <Row label="Đã tuyệt chủng">
                        {speciesMut.data.extinct == null
                          ? "—"
                          : speciesMut.data.extinct
                            ? "rồi"
                            : "chưa"}
                      </Row>
                    </div>
                  </div>
                  {Object.keys(speciesMut.data.classification).length > 0 && (
                    <div>
                      <h3 className="mb-1 text-sm font-semibold text-[var(--text)]">
                        Phân loại (GBIF)
                      </h3>
                      <p className="break-words text-sm text-[var(--text)]">
                        {[
                          "kingdom",
                          "phylum",
                          "class",
                          "order",
                          "family",
                          "genus",
                          "species",
                        ]
                          .filter((k) => speciesMut.data?.classification[k])
                          .map((k) => speciesMut.data?.classification[k])
                          .join(" › ")}
                      </p>
                    </div>
                  )}
                  {speciesMut.data.otherMatches.length > 0 && (
                    <p className="text-sm text-[var(--dim)]">
                      Kết quả gần khác: {speciesMut.data.otherMatches.join(" · ")}
                    </p>
                  )}
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {speciesMut.data.url && (
                      <a
                        href={speciesMut.data.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--accent)] underline"
                      >
                        Trang iNaturalist
                      </a>
                    )}
                    {speciesMut.data.gbif && (
                      <a
                        href={speciesMut.data.gbif}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--accent)] underline"
                      >
                        Trang GBIF
                      </a>
                    )}
                    {speciesMut.data.wikipedia && (
                      <a
                        href={speciesMut.data.wikipedia}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--accent)] underline"
                      >
                        Wikipedia
                      </a>
                    )}
                  </p>
                  {speciesMut.data.source && (
                    <p className="text-xs text-[var(--dim)]">Nguồn: {speciesMut.data.source}</p>
                  )}
                </div>
              ) : null}
            </Section>
          </>
        )}
        {/* ============ TAB INSIGHT ============ */}
        {tab === "insight" && (
          <>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Quay lại mục Thêm"
                onClick={() => setTab("more")}
                className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-medium text-[var(--text)]"
              >
                ← Thêm
              </button>
              <p className="text-base font-semibold text-[var(--text)]">Insight</p>
            </div>
            <Section title="Tóm tắt chủ đề (AI)">
              {insightSummary.isPending ? (
                <p className="text-sm text-[var(--dim)]">Đang đọc bản tóm tắt…</p>
              ) : sum?.available ? (
                <div className="flex flex-col gap-3">
                  {sum.generatedAt && (
                    <p className="mono text-xs text-[var(--dim)]">
                      Tạo lúc {fmtTime(Date.parse(sum.generatedAt) || null)}
                    </p>
                  )}
                  {sum.topics.length > 0 ? (
                    <div>
                      <h3 className="mb-1.5 text-sm font-semibold text-[var(--text)]">
                        Chủ đề nổi bật
                      </h3>
                      <ul className="flex flex-wrap gap-1.5">
                        {sum.topics.map((t) => (
                          <li
                            key={t}
                            className="rounded-full border border-[var(--border)] bg-[var(--surface2)] px-3 py-1 text-sm text-[var(--text)]"
                          >
                            {t}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {sum.mood && (
                    <Row label="Không khí chung">{sum.mood}</Row>
                  )}
                  {sum.openQuestions.length > 0 ? (
                    <div>
                      <h3 className="mb-1.5 text-sm font-semibold text-[var(--text)]">
                        Câu hỏi còn mở
                      </h3>
                      <ul className="list-disc pl-5 text-sm text-[var(--text)]">
                        {sum.openQuestions.map((q) => (
                          <li key={q} className="py-0.5">
                            {q}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-[var(--dim)]">
                  Chưa có bản tóm tắt — bản tóm tắt hằng ngày do cron tạo vào file{" "}
                  <span className="mono">insight-summary.json</span>; khi cron chạy lần đầu, mục
                  này sẽ hiện chủ đề, không khí chung và câu hỏi còn mở.
                </p>
              )}
            </Section>

            <Section
              title={`Hoạt động tin nhắn — ${insightDays} ngày gần nhất`}
              right={
                <span className="flex gap-1.5" role="group" aria-label="Chọn phạm vi ngày insight">
                  {([7, 30] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-label={`Xem insight ${d} ngày`}
                      aria-pressed={insightDays === d}
                      onClick={() => setInsightDays(d)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                        insightDays === d
                          ? "bg-[var(--accent)] text-white"
                          : "border border-[var(--border)] text-[var(--dim)]"
                      }`}
                    >
                      {d} ngày
                    </button>
                  ))}
                </span>
              }
            >
              {insights.isPending ? (
                <p className="text-sm text-[var(--dim)]">Đang đếm từ kho SQLite…</p>
              ) : ins && !ins.ok ? (
                <p className="text-sm text-[var(--danger)]">{ins.error}</p>
              ) : ins ? (
                <div className="flex flex-col gap-5">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Stat label={`Tổng tin trong ${ins.days} ngày`} value={ins.totalMessages} />
                    <Stat
                      label="Tin của bot"
                      value={`${ins.botCount} (${(ins.botRatio * 100).toFixed(1)}%)`}
                    />
                    <Stat
                      label="Người gửi khác nhau (top 10)"
                      value={ins.topSenders.length}
                    />
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">
                      Tin theo ngày
                    </h3>
                    <ul className="flex flex-col gap-1">
                      {ins.perDay.map((d) => (
                        <li key={d.date} className="flex items-center gap-2 text-xs">
                          <span className="mono w-[86px] shrink-0 text-[var(--dim)]">
                            {d.date.slice(8, 10)}/{d.date.slice(5, 7)}
                          </span>
                          <span className="h-3 min-w-0 flex-1 rounded bg-[var(--surface2)]">
                            <span
                              className="block h-3 rounded bg-[var(--accent)]"
                              style={{ width: `${Math.round((d.total / maxPerDay) * 100)}%` }}
                            />
                          </span>
                          <span className="mono w-14 shrink-0 text-right text-[var(--text)]">
                            {d.total} tin
                          </span>
                          <span className="mono w-16 shrink-0 text-right text-[var(--dim)]">
                            bot {d.bot}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">
                        Top người gửi (không tính bot)
                      </h3>
                      {ins.topSenders.length === 0 ? (
                        <p className="text-sm text-[var(--dim)]">
                          Chưa có tin nào từ người khác trong phạm vi này.
                        </p>
                      ) : (
                        <ol className="flex flex-col gap-1">
                          {ins.topSenders.map((s, i) => (
                            <li
                              key={s.uid}
                              className="flex items-baseline justify-between gap-3 py-0.5 text-sm"
                            >
                              <span className="min-w-0 truncate text-[var(--text)]">
                                <span className="mono mr-1.5 text-xs text-[var(--dim)]">
                                  {i + 1}.
                                </span>
                                {s.name}
                              </span>
                              <span className="mono shrink-0 text-[var(--dim)]">
                                {s.count} tin
                              </span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                    <div>
                      <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">
                        Tin theo loại
                      </h3>
                      <ul className="flex flex-col gap-1">
                        {KIND_LABELS.map(({ key, label }) => (
                          <li
                            key={key}
                            className="flex items-baseline justify-between gap-3 py-0.5 text-sm"
                          >
                            <span className="text-[var(--dim)]">{label}</span>
                            <span className="mono text-[var(--text)]">{ins.kinds[key]}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-[var(--text)]">
                      Hội thoại nhiều tin nhất
                    </h3>
                    {ins.topThreads.length === 0 ? (
                      <p className="text-sm text-[var(--dim)]">Chưa có hội thoại nào.</p>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {ins.topThreads.map((t) => {
                          const known =
                            t.threadType === 1
                              ? dir?.groups.find((g) => g.id === t.threadId)
                              : undefined;
                          const knownFriend =
                            t.threadType === 0
                              ? dir?.friends.find((f) => f.uid === t.threadId)
                              : undefined;
                          const label =
                            known?.name ||
                            (knownFriend ? friendDisplayName(knownFriend) : t.threadId);
                          return (
                            <li
                              key={`${t.threadType}:${t.threadId}`}
                              className="flex items-baseline justify-between gap-3 py-0.5 text-sm"
                            >
                              <span className="min-w-0 break-words text-[var(--text)]">
                                {label}
                                <span className="ml-2 text-xs text-[var(--dim)]">
                                  {t.threadType === 1 ? "Nhóm" : "Cá nhân"}
                                </span>
                                {label !== t.threadId && (
                                  <span className="mono ml-2 text-xs text-[var(--dim)]">
                                    {t.threadId}
                                  </span>
                                )}
                              </span>
                              <span className="mono shrink-0 text-[var(--dim)]">
                                {t.count} tin
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <p className="text-xs text-[var(--dim)]">
                    Số liệu đếm trực tiếp từ kho SQLite của sidecar, phạm vi{" "}
                    {fmtTime(ins.rangeStartMs)} – {fmtTime(ins.rangeEndMs)}. Tin chưa được kéo về
                    máy (backfill chưa hết) thì chưa được tính — con số phản ánh đúng phần lịch sử
                    đã có trong kho.
                  </p>
                </div>
              ) : null}
            </Section>

          </>
        )}

        {/* ============ TAB SỨC KHỎE ============ */}
        {tab === "health" && (
          <>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Quay lại mục Thêm"
                onClick={() => setTab("more")}
                className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-medium text-[var(--text)]"
              >
                ← Thêm
              </button>
              <p className="text-base font-semibold text-[var(--text)]">Sức khỏe</p>
            </div>
            <Section title="Trạng thái & sức khỏe — đọc sao cho đúng">
              {o?.health ? (
                <HealthExplainer
                  healthStatus={o.health.status}
                  bridgeClients={o.health.bridgeClients}
                  listenerOk={loggedIn && !o.health.zalo.needsRelogin}
                />
              ) : (
                <p className="text-sm text-[var(--dim)]">
                  Đang tải trạng thái từ sidecar… Nếu thấy chữ{" "}
                  <span className="mono">degraded</span>: đó là trạng thái bình thường khi không
                  có chương trình nào đang nối cầu vào sidecar — khác hẳn với listener, là đường
                  bot nghe tin Zalo.
                </p>
              )}
            </Section>

            <Section title="Khởi động lại / kết nối lại sidecar">
              <p className="mb-3 text-sm leading-relaxed text-[var(--dim)]">
                Sidecar thỉnh thoảng tự dừng (đã biết: khoảng 2 giờ một lần) và thường được
                chương trình giám sát tự khởi động lại trong 1–2 phút. Khi bot có vẻ treo — lâu
                không thấy tin mới, trạng thái không đổi — bạn có thể khởi động lại ngay tại đây
                thay vì chờ. Khởi động lại{" "}
                <strong className="text-[var(--text)]">không cần quét QR lại</strong> và không
                mất dữ liệu; trong lúc sidecar lên lại (vài chục giây), dashboard có thể tạm
                hiện “không gọi được sidecar” — đó là bình thường.
              </p>
              {confirmRestart ? (
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium text-[var(--text)]">
                    Chắc chắn khởi động lại sidecar ngay bây giờ?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-label="Xác nhận khởi động lại sidecar"
                      onClick={() => doRestart.mutate()}
                      disabled={doRestart.isPending}
                      className="rounded-lg bg-[var(--danger)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {doRestart.isPending ? "Đang khởi động lại…" : "Xác nhận khởi động lại"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestart(false)}
                      className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--text)]"
                    >
                      Huỷ
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label="Khởi động lại hoặc kết nối lại sidecar"
                  onClick={() => {
                    setConfirmRestart(true);
                    setRestartNote(null);
                  }}
                  className="rounded-lg border border-[var(--warn)] px-4 py-2.5 text-sm font-semibold text-[var(--warn)]"
                >
                  Khởi động lại sidecar
                </button>
              )}
              {restartNote && (
                <p
                  className={`mt-3 text-sm ${restartNote.ok ? "text-[var(--ok)]" : "text-[var(--danger)]"}`}
                >
                  {restartNote.text}
                </p>
              )}
              {doRestart.data && !doRestart.data.ok && !restartNote && (
                <p className="mt-3 text-sm text-[var(--danger)]">{doRestart.data.error}</p>
              )}
            </Section>

            <Section
              title={`Sức khỏe — ${healthHours === 24 ? "24 giờ" : "7 ngày"} gần nhất`}
              right={
                <span className="flex gap-1.5" role="group" aria-label="Chọn phạm vi giờ sức khỏe">
                  {([24, 168] as const).map((h) => (
                    <button
                      key={h}
                      type="button"
                      aria-label={`Xem sức khỏe ${h === 24 ? "24 giờ" : "7 ngày"}`}
                      aria-pressed={healthHours === h}
                      onClick={() => setHealthHours(h)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                        healthHours === h
                          ? "bg-[var(--accent)] text-white"
                          : "border border-[var(--border)] text-[var(--dim)]"
                      }`}
                    >
                      {h === 24 ? "24 giờ" : "7 ngày"}
                    </button>
                  ))}
                </span>
              }
            >
              {healthHistory.isPending ? (
                <p className="text-sm text-[var(--dim)]">Đang đọc log watchdog…</p>
              ) : hh ? (
                <div className="flex flex-col gap-3">
                  <Row label="Trạng thái hiện tại (từ /api/health)">
                    {hh.current?.reachable ? (
                      <span>
                        <span className="mono">{hh.current.status}</span>
                        {hh.current.zaloStatus
                          ? ` · zalo=${hh.current.zaloStatus}`
                          : ""}
                        {hh.current.needsRelogin ? (
                          <span className="text-[var(--warn)]">
                            {" "}
                            · cần đăng nhập lại
                          </span>
                        ) : null}
                        {` · chạy ${fmtUptime(hh.current.uptimeMs)}`}
                      </span>
                    ) : (
                      <span className="text-[var(--danger)]">
                        không gọi được sidecar lúc này
                      </span>
                    )}
                  </Row>
                  {hh.points.length === 0 ? (
                    <p className="text-sm text-[var(--dim)]">
                      Chưa có sự kiện nào trong log watchdog ở phạm vi này. Watchdog chỉ ghi khi
                      trạng thái đổi, khi khởi động lại, và một dòng nhịp tim mỗi giờ.
                    </p>
                  ) : (
                    <>
                      <p className="text-xs text-[var(--dim)]">
                        {hh.points.length} sự kiện trong log watchdog — khung hiện 3 dòng mới
                        nhất, cuộn xuống để xem các sự kiện cũ hơn:
                      </p>
                      <ul className="flex max-h-[172px] flex-col gap-1.5 overflow-y-auto pr-1">
                        {healthPointsDesc.map((p, i) => (
                          <li
                            key={`${p.tsMs}-${i}`}
                            className="rounded-lg bg-[var(--surface2)] px-3 py-2 text-sm"
                          >
                            <span className="mono text-xs text-[var(--dim)]">
                              {fmtTime(p.tsMs)}
                            </span>{" "}
                            <span
                              className={
                                p.event === "down" ||
                                p.event === "restart_failed" ||
                                p.event === "rate_limited" ||
                                p.event === "needs_relogin"
                                  ? "font-medium text-[var(--danger)]"
                                  : p.event === "restarted" || p.event === "recovered"
                                    ? "font-medium text-[var(--ok)]"
                                    : "font-medium text-[var(--text)]"
                              }
                            >
                              {EVENT_LABELS[p.event] ?? p.event}
                            </span>
                            <span className="mono ml-2 text-xs text-[var(--dim)]">
                              ({p.event})
                            </span>
                            {p.detail && (
                              <span className="block break-words text-xs text-[var(--dim)]">
                                {p.detail}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              ) : null}
            </Section>

            <Section title="Cập nhật & cảnh báo">
              <h3 className="mb-1 text-sm font-semibold text-[var(--text)]">
                Bản mới của sidecar (chỉ báo — không tự cập nhật)
              </h3>
              {updateCheck.isPending ? (
                <p className="text-sm text-[var(--dim)]">Đang kiểm tra bằng git…</p>
              ) : uc && !uc.ok ? (
                <p className="text-sm text-[var(--danger)]">{uc.error}</p>
              ) : uc ? (
                <div className="grid gap-x-8 sm:grid-cols-2">
                  <Row label="Commit đang chạy (local)">
                    <span className="mono">{uc.localHead ? uc.localHead.slice(0, 12) : "—"}</span>
                  </Row>
                  <Row label="Commit mới nhất (remote)">
                    <span className="mono">{uc.remoteHead ? uc.remoteHead.slice(0, 12) : "—"}</span>
                  </Row>
                  <Row label="Chênh lệch">
                    {uc.behindBy === null
                      ? "chưa tính được (không fetch — xem ghi chú)"
                      : uc.behindBy === 0
                        ? "0 — đang ở bản mới nhất"
                        : `${uc.behindBy} commit`}
                  </Row>
                  <Row label="Tag phiên bản mới nhất">
                    {uc.latestTags.length > 0 ? (
                      <span className="mono">{uc.latestTags.join(" · ")}</span>
                    ) : (
                      "repo chưa có tag nào"
                    )}
                  </Row>
                </div>
              ) : null}
              {uc?.ok && uc.hasUpdate && (
                <p className="mt-2 rounded-lg border border-[var(--warn)] p-3 text-sm text-[var(--warn)]">
                  Có bản mới trên remote — dashboard chỉ báo, không tự cập nhật. Muốn cập nhật thì
                  báo Muse kiểm tra thay đổi và duyệt trước khi áp dụng.
                </p>
              )}
              {uc?.ok && !uc.hasUpdate && (
                <p className="mt-2 text-sm text-[var(--ok)]">
                  Đang ở bản mới nhất — commit local khớp commit remote.
                </p>
              )}
              <p className="mt-2 text-xs text-[var(--dim)]">
                Kiểm tra bằng đúng 3 lệnh git chỉ đọc (rev-parse HEAD, ls-remote origin HEAD, tag).
                Không fetch nên khi hai commit khác nhau, dashboard không đoán số commit chênh
                lệch.
              </p>

              <h3 className="mb-1 mt-5 text-sm font-semibold text-[var(--text)]">
                Cảnh báo Telegram
              </h3>
              {telegramStatus.isPending ? (
                <p className="text-sm text-[var(--dim)]">Đang kiểm tra cấu hình…</p>
              ) : tg ? (
                <div className="grid gap-x-8 sm:grid-cols-2">
                  <Row label="Đã cấu hình bot token">
                    {tg.configured ? (
                      <span className="text-[var(--ok)]">rồi</span>
                    ) : (
                      <span className="text-[var(--warn)]">chưa</span>
                    )}
                  </Row>
                  <Row label="Đã nối chat nhận cảnh báo">
                    {tg.chatLinked ? (
                      <span className="text-[var(--ok)]">rồi</span>
                    ) : (
                      <span className="text-[var(--warn)]">chưa</span>
                    )}
                  </Row>
                </div>
              ) : null}
              {tg && !tg.configured && (
                <p className="mt-2 text-xs text-[var(--dim)]">
                  Chưa bật cảnh báo Telegram: cần cấp bot token và chat ID qua mục nhập an toàn
                  (không gửi qua chat thường). Dashboard chỉ hiện trạng thái đã cấu hình hay chưa —
                  không hiện token hay chat ID.
                </p>
              )}
            </Section>

            <Section title="Phân quyền & bảo vệ">
              <Row label="Người được phép nhắn riêng (ZALO_ALLOWED_USERS)">
                {o
                  ? o.config.allowedUserCount > 0
                    ? `${o.config.allowedUserCount} UID đã cấu hình`
                    : "chưa cấu hình — điền sau khi lấy UID bằng /sethome"
                  : "—"}
              </Row>
              <Row label="Chính sách tin nhắn riêng">
                <span className="mono">{o?.config.dmPolicy ?? "—"}</span>
              </Row>
              <Row label="Nhóm chỉ trả lời khi được gắn thẻ">
                {o ? (o.config.groupReplyOnlyTagged ? "bật" : "tắt") : "—"}
              </Row>
              <Row label="Giới hạn tốc độ">
                <span className="max-w-[62%] break-words text-xs leading-relaxed">{o?.config.rateLimitNote ?? "—"}</span>
              </Row>
              <p className="mt-2 text-xs text-[var(--dim)]">
                Mục này chỉ hiển thị cấu hình, chưa cho sửa.
              </p>
            </Section>

            <Section title="Giọng nói">
              <Row label="Backend chính">Giọng native của MuseAI</Row>
              <Row label="Backend dự phòng">Piper (chạy tại máy này)</Row>
              <Row label="Định dạng tin thoại Zalo">
                <span className="mono">.aac · mono · 24 kHz</span>
              </Row>
              <Row label="Giới hạn độ dài">dưới ~30 giây mỗi tin thoại</Row>
              <p className="mt-2 text-xs text-[var(--dim)]">
                VieNeu đã loại vì máy không đủ RAM. Mục này chỉ hiển thị cấu hình; nút gửi tin thoại ở
                tab Gửi tin đang khóa ở trạng thái “chưa mở, cần duyệt riêng”.
              </p>
            </Section>

            <Section title="Nhật ký sidecar">
              {o && o.logLines.length > 0 ? (
                <pre className="mono max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-[var(--surface2)] p-3 text-xs leading-relaxed text-[var(--text)]">
                  {o.logLines.join("\n")}
                </pre>
              ) : (
                <p className="text-sm text-[var(--dim)]">Chưa đọc được dòng log nào.</p>
              )}
            </Section>
          </>
        )}

        {/* ============ MỤC AI TỰ ĐỘNG (panel Thêm, P3.9) ============ */}
        {tab === "auto" && (
          <>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Quay lại mục Thêm"
                onClick={() => setTab("more")}
                className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm font-medium text-[var(--text)]"
              >
                ← Thêm
              </button>
              <p className="text-base font-semibold text-[var(--text)]">AI tự động</p>
            </div>
            <Section title="Hai công tắc trả lời tự động">
              {zaloSettings.isPending ? (
                <p className="text-sm text-[var(--dim)]">Đang đọc cài đặt từ kho…</p>
              ) : zaloSettings.isError ? (
                <div className="flex flex-col items-start gap-2">
                  <p className="text-sm text-[var(--danger)]">
                    Không đọc được cài đặt: {String(zaloSettings.error)}
                  </p>
                  <button
                    type="button"
                    aria-label="Thử tải lại cài đặt AI tự động"
                    onClick={() => zaloSettings.refetch()}
                    className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm font-medium text-[var(--text)]"
                  >
                    Thử tải lại
                  </button>
                </div>
              ) : zs && !zs.ok ? (
                <div className="flex flex-col items-start gap-2">
                  <p className="text-sm text-[var(--danger)]">
                    {zs.error ?? "Không đọc được cài đặt."}
                  </p>
                  <button
                    type="button"
                    aria-label="Thử tải lại cài đặt AI tự động"
                    onClick={() => zaloSettings.refetch()}
                    className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm font-medium text-[var(--text)]"
                  >
                    Thử tải lại
                  </button>
                </div>
              ) : zs ? (
                <>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2.5">
                    <p className="text-xs text-[var(--dim)]">Chế độ hiện tại</p>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--text)]">
                      {settingsModeText(zs.settings)}
                    </p>
                  </div>
                  <div className="divide-y divide-[var(--border)]">
                    <SettingToggle
                      label="Auto AI chat"
                      on={zs.settings.auto_ai_chat === "on"}
                      onText="Bot tự động trả lời (xem HITL để biết có cần duyệt)."
                      offText="Bot chỉ soạn nháp, chờ bạn bấm duyệt."
                      updatedAtMs={zs.updatedAtMs.auto_ai_chat}
                      stored={zs.stored.auto_ai_chat}
                      disabled={setSettingsMut.isPending || pendingDanger !== null}
                      onToggle={() => requestToggle("auto_ai_chat")}
                    />
                    <SettingToggle
                      label="HITL (người duyệt trước khi gửi)"
                      on={zs.settings.hitl === "on"}
                      onText="Mọi tin bot soạn đều chờ bạn duyệt từng tin."
                      offText="Bot tự gửi luôn khi Auto bật (chỉ trong danh mục an toàn)."
                      updatedAtMs={zs.updatedAtMs.hitl}
                      stored={zs.stored.hitl}
                      disabled={setSettingsMut.isPending || pendingDanger !== null}
                      onToggle={() => requestToggle("hitl")}
                    />
                  </div>
                  {pendingDanger ? (
                    <div className="mt-3 flex flex-col gap-2 rounded-lg border border-[var(--danger)] px-3 py-3">
                      <p className="text-sm font-semibold text-[var(--text)]">
                        Bật chế độ tự gửi tin?
                      </p>
                      <p className="text-sm leading-relaxed text-[var(--text)]">
                        P3.1 đo được chỉ 1,0% tin đủ an toàn để tự gửi (8,4% theo định
                        nghĩa rộng) — bot chỉ tự gửi chào hỏi/cảm ơn/câu đơn giản có căn
                        cứ KB; tiền bạc, hứa hẹn, hẹn gặp, sức khỏe vẫn giữ lại chờ
                        duyệt.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          aria-label="Xác nhận bật chế độ tự gửi"
                          disabled={setSettingsMut.isPending}
                          onClick={() =>
                            setSettingsMut.mutate(
                              pendingDanger.key === "auto_ai_chat"
                                ? { auto_ai_chat: pendingDanger.value }
                                : { hitl: pendingDanger.value },
                            )
                          }
                          className="rounded-lg bg-[var(--danger)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          {setSettingsMut.isPending ? "Đang lưu…" : "Xác nhận bật tự gửi"}
                        </button>
                        <button
                          type="button"
                          aria-label="Huỷ bật chế độ tự gửi"
                          onClick={() => setPendingDanger(null)}
                          className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--text)]"
                        >
                          Huỷ
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {setSettingsMut.isPending && !pendingDanger ? (
                    <p className="mt-3 text-sm text-[var(--dim)]">Đang lưu cài đặt…</p>
                  ) : null}
                  {settingsNote ? (
                    <p
                      className={`mt-3 text-sm ${
                        settingsNote.ok ? "text-[var(--ok)]" : "text-[var(--danger)]"
                      }`}
                    >
                      {settingsNote.text}
                    </p>
                  ) : null}
                  <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
                    Cài đặt được đọc và ghi qua công cụ của adapter Zalo — dashboard
                    không ghi thẳng vào kho của sidecar.
                  </p>
                </>
              ) : null}
            </Section>
          </>
        )}

        {/* ============ TAB THÊM ============ */}
        {tab === "more" && (
          <Section title="Thêm">
            <p className="mb-3 text-sm leading-relaxed text-[var(--dim)]">
              Năm mục ít dùng hơn nằm ở đây — bấm một mục để mở đúng panel của nó.
            </p>
            <ul className="flex flex-col gap-2">
              {MORE_TABS.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-label={`Mở mục ${t.label}`}
                    onClick={() => setTab(t.id)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-3 text-left"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[var(--text)]">
                        {t.label}
                      </span>
                      <span className="mt-0.5 block text-sm leading-snug text-[var(--dim)]">
                        {t.desc}
                      </span>
                    </span>
                    <span aria-hidden className="shrink-0 text-lg text-[var(--dim)]">
                      ›
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </main>

      {/* Thanh tab cố định ở đáy — mẫu Flashcards / Player: luôn hiện,
          vùng bấm lớn, nhãn một dòng không cắt, chừa safe-area ở đáy. */}
      <nav
        aria-label="Các mục làm việc"
        role="tablist"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto grid w-full max-w-5xl grid-cols-5">
          {BOTTOM_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Mở tab ${t.label}`}
                onClick={() => setTab(t.id)}
                className={`flex min-h-[56px] items-center justify-center px-1 py-3 text-[13px] font-medium whitespace-nowrap sm:text-sm ${
                  active ? "text-[var(--accent)]" : "text-[var(--dim)]"
                }`}
              >
                <span
                  className={`rounded-full px-2.5 py-1.5 sm:px-3 ${
                    active ? "bg-[var(--accent)] text-white" : ""
                  }`}
                >
                  {t.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={MORE_IDS.includes(tab)}
            aria-label="Mở mục Thêm"
            onClick={() => setTab("more")}
            className={`flex min-h-[56px] items-center justify-center px-1 py-3 text-[13px] font-medium whitespace-nowrap sm:text-sm ${
              MORE_IDS.includes(tab) ? "text-[var(--accent)]" : "text-[var(--dim)]"
            }`}
          >
            <span
              className={`rounded-full px-2.5 py-1.5 sm:px-3 ${
                MORE_IDS.includes(tab) ? "bg-[var(--accent)] text-white" : ""
              }`}
            >
              Thêm
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
