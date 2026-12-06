/**
 * zaloUserInfoQueue.ts — P0-4: Hàng đợi throttle, cache theo UID (TTL) và cooldown chống
 * lỗi "Vượt quá số request" cho `zalo:getUserInfo` + chia lô `getGroupMembersInfo` (≤200 ID / độ dài URL).
 */
import { isRateLimitError } from '../crm/ThrottlePolicy';

export const DEFAULT_USER_INFO_TTL_MS = 10 * 60_000;
export const DEFAULT_USER_INFO_GAP_MS = 600;
export const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 15 * 60_000;
export const DEFAULT_GROUP_MEMBERS_BATCH_SIZE = 200;
export const DEFAULT_GROUP_MEMBERS_MAX_URL_CHARS = 3500;

export function isZaloUserInfoRateLimited(err: unknown): boolean {
  if (isRateLimitError(err)) return true;
  const msg =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object'
      ? `${(err as any).message || ''} ${(err as any).code || ''}`
      : String(err ?? '');
  return /vượt quá số request|vuot qua so request|too many request|rate.?limit|-302|429/i.test(msg);
}

export function chunkGroupMemberIds(
  memberIds: string[],
  maxBatchSize = DEFAULT_GROUP_MEMBERS_BATCH_SIZE,
  maxUrlChars = DEFAULT_GROUP_MEMBERS_MAX_URL_CHARS,
): string[][] {
  const clean = (memberIds || []).map((id) => String(id || '').trim()).filter(Boolean);
  if (clean.length === 0) return [];
  const capSize = Math.max(1, maxBatchSize);
  const capChars = Math.max(120, maxUrlChars);

  const chunks: string[][] = [];
  let current: string[] = [];
  let currentEncodedLen = 6; // encoded `[]`

  for (const id of clean) {
    const itemEncodedLen = encodeURIComponent(`"${id}"`).length + 3; // comma + quotes
    if (
      current.length > 0 &&
      (current.length >= capSize || currentEncodedLen + itemEncodedLen > capChars)
    ) {
      chunks.push(current);
      current = [];
      currentEncodedLen = 6;
    }
    current.push(id);
    currentEncodedLen += itemEncodedLen;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

export function mergeGroupMembersInfoResponses(responses: any[]): any {
  const mergedProfiles: Record<string, any> = {};
  const mergedMembersInfo: Record<string, any> = {};
  const unchanged: string[] = [];

  for (const r of responses || []) {
    if (!r || typeof r !== 'object') continue;
    const p = r.profiles ?? r.membersInfo ?? r.data?.membersInfo ?? {};
    if (p && typeof p === 'object') {
      Object.assign(mergedProfiles, p);
      Object.assign(mergedMembersInfo, p);
    }
    if (Array.isArray(r.unchanged_profiles)) {
      unchanged.push(...r.unchanged_profiles);
    }
  }

  return {
    profiles: mergedProfiles,
    membersInfo: mergedMembersInfo,
    unchanged_profiles: unchanged,
  };
}

interface CachedProfileEntry {
  profile: any;
  expiresAt: number;
}

export interface ZaloUserInfoQueueOptions {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  ttlMs?: number;
  minGapMs?: number;
  rateLimitCooldownMs?: number;
  maxCachePerAccount?: number;
}

export class ZaloUserInfoQueue {
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly ttlMs: number;
  private readonly minGapMs: number;
  private readonly rateLimitCooldownMs: number;
  private readonly maxCachePerAccount: number;

  private readonly cacheByAccount = new Map<string, Map<string, CachedProfileEntry>>();
  private readonly cooldownUntilByAccount = new Map<string, number>();
  private readonly lastCallAtByAccount = new Map<string, number>();
  private readonly chainByAccount = new Map<string, Promise<any>>();

  constructor(opts: ZaloUserInfoQueueOptions = {}) {
    this.now = opts.now || Date.now;
    this.sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.ttlMs = opts.ttlMs ?? DEFAULT_USER_INFO_TTL_MS;
    this.minGapMs = opts.minGapMs ?? DEFAULT_USER_INFO_GAP_MS;
    this.rateLimitCooldownMs = opts.rateLimitCooldownMs ?? DEFAULT_RATE_LIMIT_COOLDOWN_MS;
    this.maxCachePerAccount = opts.maxCachePerAccount ?? 2000;
  }

  isCoolingDown(zaloId: string): boolean {
    const until = this.cooldownUntilByAccount.get(zaloId) || 0;
    return until > this.now();
  }

  setCooldownUntil(zaloId: string, untilTs: number): void {
    if (untilTs > this.now()) {
      this.cooldownUntilByAccount.set(zaloId, untilTs);
    }
  }

  private getAccountCache(zaloId: string): Map<string, CachedProfileEntry> {
    let map = this.cacheByAccount.get(zaloId);
    if (!map) {
      map = new Map();
      this.cacheByAccount.set(zaloId, map);
    }
    return map;
  }

  async getUserInfo(
    zaloId: string,
    userIdInput: string | string[],
    fetcher: (ids: string | string[]) => Promise<any>,
  ): Promise<any> {
    const rawList = Array.isArray(userIdInput) ? userIdInput : [userIdInput];
    const requestedIds = Array.from(
      new Set(
        rawList
          .map((id) => String(id || '').replace(/_0$/, '').trim())
          .filter(Boolean),
      ),
    );
    if (requestedIds.length === 0) return { changed_profiles: {} };

    const nowTs = this.now();
    const accCache = this.getAccountCache(zaloId);
    const cachedProfiles: Record<string, any> = {};
    const missingIds: string[] = [];

    for (const id of requestedIds) {
      const hit = accCache.get(id);
      if (hit && hit.expiresAt > nowTs) {
        cachedProfiles[id] = hit.profile;
      } else {
        missingIds.push(id);
      }
    }

    if (missingIds.length === 0) {
      return { changed_profiles: cachedProfiles, fromCache: true };
    }

    const cooldownUntil = this.cooldownUntilByAccount.get(zaloId) || 0;
    if (cooldownUntil > nowTs) {
      const waitSec = Math.ceil((cooldownUntil - nowTs) / 1000);
      if (Object.keys(cachedProfiles).length > 0) {
        return { changed_profiles: cachedProfiles, partialFromCache: true };
      }
      throw new Error(`Zalo đang giới hạn tốc độ — tạm dừng getUserInfo thêm ${waitSec}s`);
    }

    const prevChain = this.chainByAccount.get(zaloId) || Promise.resolve();
    const task = prevChain
      .catch(() => {})
      .then(async () => {
        const currentCooldown = this.cooldownUntilByAccount.get(zaloId) || 0;
        const t0 = this.now();
        if (currentCooldown > t0) {
          const waitSec = Math.ceil((currentCooldown - t0) / 1000);
          throw new Error(`Zalo đang giới hạn tốc độ — tạm dừng getUserInfo thêm ${waitSec}s`);
        }

        const lastCall = this.lastCallAtByAccount.get(zaloId) || 0;
        const elapsed = t0 - lastCall;
        if (lastCall > 0 && elapsed < this.minGapMs) {
          await this.sleep(this.minGapMs - elapsed);
        }

        this.lastCallAtByAccount.set(zaloId, this.now());
        try {
          const arg = Array.isArray(userIdInput)
            ? missingIds
            : missingIds.length === 1
            ? missingIds[0]
            : missingIds;
          const res = await fetcher(arg);
          const changed = res?.changed_profiles || {};
          const exp = this.now() + this.ttlMs;
          for (const id of missingIds) {
            const p = changed[id] ?? changed[`${id}_0`] ?? null;
            if (p) {
              if (accCache.size >= this.maxCachePerAccount) {
                const oldestKey = accCache.keys().next().value;
                if (oldestKey) accCache.delete(oldestKey);
              }
              accCache.set(id, { profile: p, expiresAt: exp });
              cachedProfiles[id] = p;
            }
          }
          return {
            ...(res && typeof res === 'object' ? res : {}),
            changed_profiles: {
              ...changed,
              ...cachedProfiles,
            },
          };
        } catch (err: any) {
          if (isZaloUserInfoRateLimited(err)) {
            this.cooldownUntilByAccount.set(zaloId, this.now() + this.rateLimitCooldownMs);
          }
          throw err;
        }
      });

    this.chainByAccount.set(zaloId, task);
    return task;
  }
}

export const defaultZaloUserInfoQueue = new ZaloUserInfoQueue();
