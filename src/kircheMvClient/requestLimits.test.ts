import axios from "axios";
import { getExport } from "./getExport";
import { readDetails, refreshDetails } from "./fetchEventDetails/refreshDetails";
import { LIMITS } from "./store";

const DAY = 24 * 60 * 60 * 1000;
const mockStore = new Map<string, { value: any; until: number }>();
jest.mock("@vercel/functions", () => ({
  getCache: () => ({
    get: async (k: string) => {
      const hit = mockStore.get(k);
      return hit && hit.until > Date.now() ? hit.value : null;
    },
    set: async (k: string, value: any, { ttl }: { ttl: number }) => {
      mockStore.set(k, { value, until: Date.now() + ttl * 1000 });
    },
  }),
}));
jest.mock("axios");
const get = axios.get as jest.Mock;

const PAGE = `<div class="export_dropdown"><a title="Formatierte Daten zB für einen Import in einen Kalender" href="/export?action=ics">x</a></div>`;
const ICS = "BEGIN:VCALENDAR\nEND:VCALENDAR";
const online = () =>
  get.mockImplementation(async (url: string) => {
    if (url.includes("action=ics")) return { data: ICS };
    if (url.includes("/veranstaltung/")) return { data: '<div class="eventbox"><p>Text</p></div>' };
    return { data: PAGE };
  });
const offline = (status = 410) =>
  get.mockRejectedValue({ response: { status } });

let now = new Date("2026-12-14T08:00:00Z").getTime();
const events = (n: number): any[] =>
  Array.from({ length: n }, (_, i) => ({
    uid: String(i),
    url: `https://www.kirche-mv.de/veranstaltung/${i}`,
    start: new Date(now + (i + 1) * DAY),
  }));
const run = async (list: any[]) => refreshDetails(list, await readDetails(list));

beforeEach(() => {
  mockStore.clear();
  get.mockReset();
  LIMITS.detailDelay = 0;
  now = new Date("2026-12-14T08:00:00Z").getTime();
  jest.spyOn(Date, "now").mockImplementation(() => now);
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(console, "debug").mockImplementation(() => {});
});

describe("export", () => {
  test("two requests, then none for a day", async () => {
    online();
    for (let i = 0; i < 10; i++) expect(await getExport(20)).toBe(ICS);
    expect(get).toHaveBeenCalledTimes(2);
    now += 1.01 * DAY;
    await getExport(20);
    expect(get).toHaveBeenCalledTimes(4);
  });

  test("one failed request pauses all categories", async () => {
    offline();
    await expect(getExport(20)).rejects.toThrow("HTTP 410");
    await expect(getExport(16)).rejects.toThrow("paused");
    await expect(getExport(20)).rejects.toThrow("paused");
    expect(get).toHaveBeenCalledTimes(1);
  });

  test("uses the last export while kirche-mv.de does not answer", async () => {
    online();
    await getExport(20);
    now += 2 * DAY;
    offline();
    expect(await getExport(20)).toBe(ICS);
  });
});

describe("detail pages", () => {
  test("few per run and per day, each page once a week", async () => {
    online();
    const list = events(30);
    await run(list);
    expect(get).toHaveBeenCalledTimes(LIMITS.detailsPerRun);
    for (let i = 0; i < 10; i++) await run(list);
    expect(get).toHaveBeenCalledTimes(LIMITS.detailsPerDay);
    const urls = get.mock.calls.map(([url]) => url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  test("checks a known page again after a week, not earlier", async () => {
    online();
    const list = events(1);
    list[0].start = new Date(now + 60 * DAY);
    await run(list);
    now += 6 * DAY;
    await run(list);
    expect(get).toHaveBeenCalledTimes(1);
    now += 2 * DAY;
    await run(list);
    expect(get).toHaveBeenCalledTimes(2);
  });

  test("stops at the first failure", async () => {
    offline();
    await run(events(30));
    await run(events(30));
    expect(get).toHaveBeenCalledTimes(1);
  });

  test("a missing page does not stop the others", async () => {
    offline(404);
    await run(events(3));
    await run(events(3));
    expect(get).toHaveBeenCalledTimes(3);
  });
});
