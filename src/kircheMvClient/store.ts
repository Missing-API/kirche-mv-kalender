import { getCache } from "@vercel/functions";

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

/** How rarely we ask kirche-mv.de. All values in seconds. */
export const LIMITS = {
  /** The export of a category is fetched at most once within this time. */
  feedFresh: DAY,
  /** An older export is still used if kirche-mv.de does not answer. */
  feedKeep: 7 * DAY,
  /** A detail page is checked again for changes after this time. */
  detailFresh: 7 * DAY,
  detailKeep: 60 * DAY,
  /** No request at all for this time after any failure. */
  pauseAfterFailure: 6 * HOUR,
  /** Detail pages per feed call and per day (all feeds together). */
  detailsPerRun: 5,
  detailsPerDay: 20,
  /** Wait between two detail pages. */
  detailDelay: 3,
};

export interface Stored<T> {
  fetchedAt: number;
  value: T;
}

// Vercel Runtime Cache: shared by all instances and kept across deployments.
// Outside of Vercel the package falls back to an in-memory cache.
const cache = () => getCache({ namespace: "kirche-mv" });

export const read = async <T>(key: string): Promise<Stored<T> | undefined> =>
  ((await cache().get(key)) as Stored<T> | null | undefined) || undefined;

export const write = async <T>(
  key: string,
  value: T,
  ttl: number
): Promise<void> => cache().set(key, { fetchedAt: Date.now(), value }, { ttl });

export const isFresh = (
  stored: Stored<unknown> | undefined,
  seconds: number
): boolean => !!stored && Date.now() - stored.fetchedAt < seconds * 1000;

/** True while we leave kirche-mv.de alone after a failure. */
export const isPaused = async (): Promise<boolean> =>
  !!(await read("pause"));

export const pause = async (reason: string): Promise<void> =>
  write("pause", reason, LIMITS.pauseAfterFailure);
