import { getIcsDate } from "./getIcsDate";

describe("should create a UTC number array for ics date", () => {
  test("summer date", () => {
    expect(getIcsDate("2023-04-03T16:30:00.000Z")).toEqual([2023, 4, 3, 16, 30]);
  });

  test("winter date as Date object", () => {
    expect(getIcsDate(new Date("2026-12-14T14:00:00.000Z"))).toEqual([
      2026, 12, 14, 14, 0,
    ]);
  });
});
