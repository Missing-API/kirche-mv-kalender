import ical from "node-ical";
import { Categories } from "./categories";
import { mapKircheMvEventToIcsEvent } from "./mapKircheMvEventToIcsEvent";
const ics = require("ics");

const feed = (start: string, end: string) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:test",
    "BEGIN:VEVENT",
    "UID:1",
    "LOCATION:Musterkirche",
    "SUMMARY:Testkonzert",
    `DTSTART:${start}`,
    `DTEND:${end}`,
    "URL:https://www.kirche-mv.de/veranstaltung/1",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

const roundTrip = (start: string, end: string): string => {
  const event: any = Object.values(ical.sync.parseICS(feed(start, end))).find(
    (e: any) => e.type === "VEVENT"
  );
  const { error, value } = ics.createEvents([
    mapKircheMvEventToIcsEvent(event, Categories[0]),
  ]);
  expect(error).toBeNull();
  return value;
};

describe("keeps the UTC times of kirche-mv.de", () => {
  test.each([
    ["winter", "20261214T140000Z", "20261214T153000Z"],
    ["summer", "20260704T170000Z", "20260704T190000Z"],
  ])("%s", (_name, start, end) => {
    const value = roundTrip(start, end);
    expect(value).toContain(`DTSTART:${start}`);
    expect(value).toContain(`DTEND:${end}`);
  });

  test("swaps start and end if the source mixed them up", () => {
    const value = roundTrip("20261214T153000Z", "20261214T140000Z");
    expect(value).toContain("DTSTART:20261214T140000Z");
    expect(value).toContain("DTEND:20261214T153000Z");
  });
});

describe("description", () => {
  const event = (extra: object): any => ({
    uid: "1",
    location: "Musterkirche",
    summary: "Testkonzert",
    start: new Date("2026-12-14T14:00:00Z"),
    end: new Date("2026-12-14T15:00:00Z"),
    url: "https://www.kirche-mv.de/veranstaltung/1",
    ...extra,
  });
  const text = (extra: object) =>
    mapKircheMvEventToIcsEvent(event(extra), Categories[0]).description;

  test("uses the text of the export", () => {
    expect(text({ description: "Eintritt frei" })).toContain("Eintritt frei");
  });

  test("prefers the detail page", () => {
    const result = text({ description: "kurz", detailedDescription: "lang" });
    expect(result).toContain("lang");
    expect(result).not.toContain("kurz");
  });

  test("falls back to the title", () => {
    expect(text({ description: "" })).toContain("Testkonzert");
  });
});
