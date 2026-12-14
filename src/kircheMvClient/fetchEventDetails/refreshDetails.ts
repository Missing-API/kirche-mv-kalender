import { AxiosError } from "axios";
import { TIcsEvent } from "../../event";
import { describeRequestError } from "../describeRequestError";
import { isFresh, isPaused, LIMITS, pause, read, Stored, write } from "../store";
import { fetchEventDetails } from "./fetchEventDetails";
import { EventDetails } from "./types";

export type StoredDetails = Map<string, Stored<EventDetails>>;

const key = (uid: string) => `detail:${uid}`;
const budgetKey = () => `details-budget:${new Date().toISOString().slice(0, 10)}`;
const wait = (seconds: number) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** Details we already know. Never sends a request to kirche-mv.de. */
export const readDetails = async (
  events: TIcsEvent[]
): Promise<StoredDetails> => {
  const result: StoredDetails = new Map();
  await Promise.all(
    events.map(async ({ uid }) => {
      const stored = await read<EventDetails>(key(uid));
      if (stored) result.set(uid, stored);
    })
  );
  return result;
};

/**
 * New events first (soonest first), then those not checked for a week,
 * longest unchecked first. Past events are skipped.
 */
export const selectEvents = (
  events: TIcsEvent[],
  known: StoredDetails,
  limit: number
): TIcsEvent[] => {
  const upcoming = events.filter(
    (e) => e.url && new Date(e.start).getTime() > Date.now()
  );
  const unknown = upcoming
    .filter((e) => !known.has(e.uid))
    .sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const outdated = upcoming
    .filter((e) => known.has(e.uid) && !isFresh(known.get(e.uid), LIMITS.detailFresh))
    .sort((a, b) => known.get(a.uid)!.fetchedAt - known.get(b.uid)!.fetchedAt);
  return [...unknown, ...outdated].slice(0, Math.max(0, limit));
};

/**
 * Loads a few detail pages, one after the other, and stores them for later
 * feed calls. Stops at the first failure.
 */
export const refreshDetails = async (
  events: TIcsEvent[],
  known: StoredDetails
): Promise<void> => {
  if (await isPaused()) return;

  const used = (await read<number>(budgetKey()))?.value || 0;
  const selected = selectEvents(
    events,
    known,
    Math.min(LIMITS.detailsPerRun, LIMITS.detailsPerDay - used)
  );
  if (selected.length === 0) return;
  // reserve before the first request, so parallel feed calls see it
  await write(budgetKey(), used + selected.length, 2 * 24 * 60 * 60);

  for (let i = 0; i < selected.length; i++) {
    if (i > 0) await wait(LIMITS.detailDelay);
    const { uid, url } = selected[i];
    try {
      await write(key(uid), await fetchEventDetails(url.trim()), LIMITS.detailKeep);
    } catch (error) {
      if ((error as AxiosError).response?.status === 404) {
        // page is gone, this is no reason to stop
        await write(key(uid), {}, LIMITS.detailKeep);
        continue;
      }
      const reason = describeRequestError(error);
      console.error(`detail pages stopped: ${reason}`);
      await pause(reason);
      return;
    }
  }
};
