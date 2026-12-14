import { describeRequestError } from "./describeRequestError";
import { fetchIcsExport } from "./fetchIcsExport";
import { getIcsUrlByCategory } from "./getIcsUrlByCategory";
import { isFresh, isPaused, LIMITS, pause, read, write } from "./store";

/**
 * Raw ICS export of a category, requested at most once a day (two requests:
 * event page with the current export link, then the export). If kirche-mv.de
 * does not answer, the last export is used for up to a week.
 */
export const getExport = async (categoryId: number): Promise<string> => {
  const key = `export:${categoryId}`;
  const stored = await read<string>(key);
  if (stored && isFresh(stored, LIMITS.feedFresh)) return stored.value;

  let reason = "paused after a failure";
  if (!(await isPaused())) {
    try {
      const data = await fetchIcsExport(await getIcsUrlByCategory(categoryId));
      await write(key, data, LIMITS.feedKeep);
      return data;
    } catch (error) {
      reason = describeRequestError(error);
      await pause(reason);
    }
  }

  console.error(`kirche-mv.de not available: ${reason}`);
  if (stored) return stored.value;
  throw new Error(reason);
};
