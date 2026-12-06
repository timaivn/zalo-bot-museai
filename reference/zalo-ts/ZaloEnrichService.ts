/**
 * ZaloEnrichService — wire nền cho Z07 (bù tên thành viên nhóm, 0 lời gọi Zalo) và
 * Z08 (làm mới hồ sơ qua `getUserInfo`, có ngân sách). Logic + ngân sách ở pure module
 * `memberNameBackfill.ts` / `profileRefreshPolicy.ts`; service chỉ lấy connection, gọi, ghi.
 * Cả 2 sau flag mặc định TẮT. Account OA (mirror) không có connection cá nhân ⇒ tự bỏ qua.
 */
import { getUidCapture } from '../crm/uid/UidCaptureService';
import { UID_CAPTURE_FLAG } from '../crm/uid/uidSchema';
import {
  ALIAS_MAX_PAGES, ALIAS_PAGE_GAP_MS, ALIAS_PAGE_JITTER_MS, ALIAS_PAGE_SIZE, ALIAS_RATE_LIMIT_PAUSE_MS,
  aliasItemsFrom, aliasStateKey, canRunAliasSync, diffAliases, parseAliasState,
} from '../crm/uid/uidAliasSync';
import {
  GROUP_REFRESH_BATCH, GROUP_REFRESH_GAP_MS, GROUP_REFRESH_JITTER_MS, GROUP_REFRESH_MAX_BATCHES, GROUP_REFRESH_PAUSE_MS,
  canRunGroupRefresh, groupDataFrom, groupRefreshStateKey, parseGroupRefreshState,
} from '../crm/uid/groupInfo';
import { markGroupChecked, selectGroupsDue } from '../crm/uid/groupInfoStore';
import { groupRefreshGate, type GroupRefreshPhase } from '../crm/uid/groupRefreshView';
import ConnectionManager from '../../utils/ConnectionManager';
import { sleep } from '../../utils/sleep';
import Logger from '../../utils/Logger';
import Metrics from '../../utils/Metrics';
import DatabaseService from '../database/DatabaseService';
import { isFlagOn } from '../settings/FeatureFlagService';
import { isRateLimitError } from '../crm/ThrottlePolicy';
import { describeZaloError } from './zaloError';
import { isNotGroupMemberError, recordSelfLeftGroupEvent } from './groupMemberBackfill';
import { namedPercent, ZALO_LOCAL_ENRICH_FLAG } from './memberNameBackfill';
import {
  PROFILE_FIRST_RUN_DELAY_MS,
  PROFILE_RATE_LIMIT_PAUSE_MS,
  ZALO_PROFILE_REFRESH_FLAG,
  batchGapMs,
  canRun,
  chunk,
  mapUserToProfileUpdate,
  parseRefreshState,
  profileFor,
  selectDueContacts,
  type RefreshState,
} from './profileRefreshPolicy';

const TICK_MS = 30 * 60 * 1000;
const stateKey = (zaloId: string) => `zalo_profile_refresh_state:${zaloId}`;

type Sleep = (ms: number) => Promise<void>;
const realSleep: Sleep = sleep;

export default class ZaloEnrichService {
  private static running = new Set<string>();
  private static timer: NodeJS.Timeout | null = null;

  static start(): void {
    if (this.timer) return;
    const tick = () => { this.tick().catch((e) => Logger.warn(`[ZaloEnrich] tick failed: ${describeZaloError(e)}`)); };
    setTimeout(tick, PROFILE_FIRST_RUN_DELAY_MS).unref?.();
    this.timer = setInterval(tick, TICK_MS);
    this.timer.unref?.();
  }

  static async tick(): Promise<void> {
    const ids = [...ConnectionManager.getAllConnections().keys()];
    for (const zaloId of ids) {
      if (isFlagOn(ZALO_LOCAL_ENRICH_FLAG)) this.backfillMemberNames(zaloId);
      if (isFlagOn(ZALO_PROFILE_REFRESH_FLAG)) await this.refreshProfiles(zaloId);
      if (DatabaseService.getInstance().getSetting(UID_CAPTURE_FLAG) === '1') {
        await this.syncAliases(zaloId);
        await this.refreshGroupInfo(zaloId);
      }
    }
  }

  static groupRefreshGate(zaloId: string, now: number = Date.now()): { phase: GroupRefreshPhase; waitMs: number } {
    const state = parseGroupRefreshState(DatabaseService.getInstance().getSetting(groupRefreshStateKey(zaloId)));
    return groupRefreshGate(state, now, this.running.has(`groupinfo:${zaloId}`));
  }

  /** Nút "Làm mới ngay": đúng 1 lượt ngân sách của job nền, chạy nền (không chờ), không vượt lệnh dừng khi Zalo giới hạn. */
  static startManualGroupRefresh(zaloId: string, fixedNow?: number): { started: boolean; reason?: string } {
    const now = fixedNow ?? Date.now();
    if (!ConnectionManager.isConnected(zaloId)) return { started: false, reason: 'not_connected' };
    const gate = this.groupRefreshGate(zaloId, now);
    if (gate.phase !== 'ready') return { started: false, reason: gate.phase };
    this.refreshGroupInfo(zaloId, { ...(fixedNow !== undefined ? { now: () => fixedNow } : {}), force: true }).catch((e) => Logger.warn(`[ZaloEnrich] ${zaloId}: làm mới nhóm bằng tay lỗi: ${describeZaloError(e)}`));
    return { started: true };
  }

  /** Thông tin nhóm (mô tả, ngày tạo, tổng/tối đa thành viên, cài đặt) + tên thành viên còn trống qua `getGroupInfo` theo lô. Chỉ ĐỌC; ngân sách ở `groupInfo.ts`. */
  static async refreshGroupInfo(zaloId: string, opts: { now?: () => number; sleep?: Sleep; force?: boolean } = {}): Promise<{ requested: number; batches: number; stopped?: string }> {
    const now = opts.now || Date.now;
    const sleep = opts.sleep || realSleep;
    const db = DatabaseService.getInstance();
    const key = `groupinfo:${zaloId}`;
    if (this.running.has(key)) return { requested: 0, batches: 0, stopped: 'running' };
    const conn: any = ConnectionManager.getConnection(zaloId);
    if (!conn?.api || !ConnectionManager.isConnected(zaloId)) return { requested: 0, batches: 0, stopped: 'not_connected' };
    const state = parseGroupRefreshState(db.getSetting(groupRefreshStateKey(zaloId)));
    if (!opts.force && !canRunGroupRefresh(state, now())) return { requested: 0, batches: 0, stopped: 'budget' };
    this.running.add(key);
    let requested = 0; let batches = 0;
    try {
      db.setSetting(groupRefreshStateKey(zaloId), JSON.stringify({ ...state, lastRunAt: now() }));
      const due = selectGroupsDue(db as any, zaloId, now(), GROUP_REFRESH_BATCH * GROUP_REFRESH_MAX_BATCHES);
      for (let i = 0; i < due.length; i += GROUP_REFRESH_BATCH) {
        if (!ConnectionManager.isConnected(zaloId)) return { requested, batches, stopped: 'not_connected' };
        const ids = due.slice(i, i + GROUP_REFRESH_BATCH);
        let res: any;
        try {
          res = await conn.api.getGroupInfo(ids);
        } catch (e: any) {
          Metrics.count('zalo.enrich.group_info_error');
          if (isRateLimitError(e)) {
            db.setSetting(groupRefreshStateKey(zaloId), JSON.stringify({ lastRunAt: now(), pausedUntil: now() + GROUP_REFRESH_PAUSE_MS }));
            Logger.warn(`[ZaloEnrich] ${zaloId}: Zalo giới hạn — dừng làm mới thông tin nhóm 7 ngày (${describeZaloError(e)})`);
            return { requested, batches, stopped: 'rate_limited' };
          }
          if (isNotGroupMemberError(e)) {
            const t = now();
            for (const gid of ids) {
              markGroupChecked(db as any, zaloId, gid, t);
              try { recordSelfLeftGroupEvent(db as any, zaloId, gid, t); } catch { /* best-effort Z3 left event */ }
            }
            Logger.log(`[ZaloEnrich] ${zaloId}: nhóm đã rời/giải tán (${ids.length} nhóm) — đánh dấu đã kiểm`);
            continue;
          }
          Logger.warn(`[ZaloEnrich] ${zaloId}: getGroupInfo lỗi — dừng lượt này (${describeZaloError(e)})`);
          return { requested, batches, stopped: 'error' };
        }
        requested += ids.length; batches++;
        const returned = groupDataFrom(res);
        const renamed = getUidCapture().groupInfo(zaloId, res, 'getGroupInfo.enrich');
        const t = now();
        for (const gid of ids) if (!returned[gid]) markGroupChecked(db as any, zaloId, gid, t);
        if (renamed) Logger.log(`[ZaloEnrich] ${zaloId}: cập nhật tên/ảnh nhóm từ getGroupInfo`);
        Metrics.count('zalo.enrich.group_info', ids.length);
        if (i + GROUP_REFRESH_BATCH < due.length) await sleep(GROUP_REFRESH_GAP_MS + Math.floor(Math.random() * GROUP_REFRESH_JITTER_MS));
      }
      if (requested) Logger.log(`[ZaloEnrich] ${zaloId}: làm mới thông tin ${requested} nhóm (${batches} lô)`);
      return { requested, batches };
    } finally {
      this.running.delete(key);
    }
  }

  /** Đồng bộ alias (biệt danh bạn bè) về `contacts.alias` + lịch sử hồ sơ UID. Chỉ ĐỌC; ngân sách ở `uidAliasSync.ts`. */
  static async syncAliases(zaloId: string, opts: { now?: () => number; sleep?: Sleep; force?: boolean } = {}): Promise<{ pages: number; seen: number; changed: number; stopped?: string }> {
    const now = opts.now || Date.now;
    const sleep = opts.sleep || realSleep;
    const db = DatabaseService.getInstance();
    const key = `alias:${zaloId}`;
    if (this.running.has(key)) return { pages: 0, seen: 0, changed: 0, stopped: 'running' };
    const conn: any = ConnectionManager.getConnection(zaloId);
    if (!conn?.api || !ConnectionManager.isConnected(zaloId)) return { pages: 0, seen: 0, changed: 0, stopped: 'not_connected' };
    const state = parseAliasState(db.getSetting(aliasStateKey(zaloId)));
    if (!opts.force && !canRunAliasSync(state, now())) return { pages: 0, seen: 0, changed: 0, stopped: 'budget' };
    this.running.add(key);
    let pages = 0; let seen = 0; let changed = 0;
    try {
      db.setSetting(aliasStateKey(zaloId), JSON.stringify({ ...state, lastRunAt: now() }));
      const current = new Map<string, string>();
      for (const r of db.query<{ contact_id: string; alias: string }>(`SELECT contact_id, alias FROM contacts WHERE owner_zalo_id = ? AND channel = 'zalo' AND COALESCE(alias, '') <> ''`, [zaloId])) current.set(r.contact_id, r.alias);
      for (let page = 1; page <= ALIAS_MAX_PAGES; page++) {
        if (!ConnectionManager.isConnected(zaloId)) return { pages, seen, changed, stopped: 'not_connected' };
        let res: any;
        try {
          res = await conn.api.getAliasList(ALIAS_PAGE_SIZE, page);
        } catch (e: any) {
          Metrics.count('zalo.enrich.alias_error');
          if (isRateLimitError(e)) {
            db.setSetting(aliasStateKey(zaloId), JSON.stringify({ lastRunAt: now(), pausedUntil: now() + ALIAS_RATE_LIMIT_PAUSE_MS }));
            Logger.warn(`[ZaloEnrich] ${zaloId}: Zalo giới hạn — dừng đồng bộ alias 7 ngày (${describeZaloError(e)})`);
            return { pages, seen, changed, stopped: 'rate_limited' };
          }
          Logger.warn(`[ZaloEnrich] ${zaloId}: getAliasList lỗi — dừng lượt này (${describeZaloError(e)})`);
          return { pages, seen, changed, stopped: 'error' };
        }
        pages++;
        const items = aliasItemsFrom(res);
        if (!items.length) break;
        seen += items.length;
        for (const it of diffAliases(items, current)) {
          db.setContactAlias(zaloId, it.userId, it.alias);
          getUidCapture().fields(zaloId, it.userId, [{ field: 'alias', value: it.alias }], 'getAliasList');
          current.set(it.userId, it.alias);
          changed++;
        }
        if (items.length < ALIAS_PAGE_SIZE) break;
        await sleep(ALIAS_PAGE_GAP_MS + Math.floor(Math.random() * ALIAS_PAGE_JITTER_MS));
      }
      if (seen) Logger.log(`[ZaloEnrich] ${zaloId}: alias ${seen} mục, đổi ${changed}`);
      return { pages, seen, changed };
    } finally {
      this.running.delete(key);
    }
  }

  /** Z07: bù tên thành viên nhóm từ dữ liệu có sẵn. */
  static backfillMemberNames(zaloId: string): { total: number; namedBefore: number; namedAfter: number } {
    const r = DatabaseService.getInstance().backfillGroupMemberNames(zaloId);
    if (r.namedAfter > r.namedBefore) {
      Metrics.count('zalo.enrich.member_names', r.namedAfter - r.namedBefore);
      Logger.log(`[ZaloEnrich] ${zaloId}: tên thành viên nhóm ${namedPercent({ total: r.total, named: r.namedBefore })}% → ${namedPercent({ total: r.total, named: r.namedAfter })}% (+${r.namedAfter - r.namedBefore})`);
    }
    return r;
  }

  /** Z08: 1 lượt làm mới hồ sơ cho 1 account — tôn trọng ngân sách, dừng khi rate-limit. */
  static async refreshProfiles(zaloId: string, opts: { now?: () => number; sleep?: Sleep; force?: boolean } = {}): Promise<{ requested: number; applied: number; stopped?: string }> {
    const now = opts.now || Date.now;
    const sleep = opts.sleep || realSleep;
    const db = DatabaseService.getInstance();
    if (this.running.has(zaloId)) return { requested: 0, applied: 0, stopped: 'running' };
    const conn: any = ConnectionManager.getConnection(zaloId);
    if (!conn?.api || !ConnectionManager.isConnected(zaloId)) return { requested: 0, applied: 0, stopped: 'not_connected' };
    const state: RefreshState = parseRefreshState(db.getSetting(stateKey(zaloId)));
    if (!opts.force && !canRun(state, now())) return { requested: 0, applied: 0, stopped: 'budget' };

    this.running.add(zaloId);
    let requested = 0;
    let applied = 0;
    try {
      db.setSetting(stateKey(zaloId), JSON.stringify({ ...state, lastRunAt: now() }));
      const batches = chunk(selectDueContacts(db.getZaloProfileCandidates(zaloId), now()));
      for (let i = 0; i < batches.length; i++) {
        if (!isFlagOn(ZALO_PROFILE_REFRESH_FLAG) && !opts.force) return { requested, applied, stopped: 'flag_off' };
        if (!ConnectionManager.isConnected(zaloId)) return { requested, applied, stopped: 'not_connected' };
        const ids = batches[i];
        requested += ids.length;
        let res: any;
        try {
          res = await conn.api.getUserInfo(ids);
        } catch (e: any) {
          Metrics.count('zalo.enrich.profile_error');
          if (isRateLimitError(e)) {
            db.setSetting(stateKey(zaloId), JSON.stringify({ pausedUntil: now() + PROFILE_RATE_LIMIT_PAUSE_MS, lastRunAt: now() }));
            Logger.warn(`[ZaloEnrich] ${zaloId}: Zalo giới hạn — dừng làm mới hồ sơ 7 ngày (${describeZaloError(e)})`);
            return { requested, applied, stopped: 'rate_limited' };
          }
          Logger.warn(`[ZaloEnrich] ${zaloId}: getUserInfo lỗi — dừng lượt này (${describeZaloError(e)})`);
          return { requested, applied, stopped: 'error' };
        }
        const t = now();
        getUidCapture().userInfo(zaloId, res, 'getUserInfo.enrich');
        for (const uid of ids) {
          const upd = mapUserToProfileUpdate(profileFor(res, uid));
          if (upd) { db.applyZaloProfile(zaloId, uid, upd, t); applied++; }
          else db.markZaloProfileSynced(zaloId, uid, t);
        }
        Metrics.count('zalo.enrich.profiles', ids.length);
        if (i < batches.length - 1) await sleep(batchGapMs());
      }
      if (requested) Logger.log(`[ZaloEnrich] ${zaloId}: làm mới ${applied}/${requested} hồ sơ`);
      return { requested, applied };
    } finally {
      this.running.delete(zaloId);
    }
  }
}
