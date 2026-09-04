import { describe, it, expect } from "vitest";
import { toSeries } from "../src/aggregate";

const days = [
  { date: "2025-01-01", count: 2 }, // Wed -> week of Sun 2024-12-29
  { date: "2025-01-02", count: 3 }, // Thu -> same week
  { date: "2025-01-08", count: 5 }, // Wed -> week of Sun 2025-01-05
  { date: "2025-02-03", count: 1 }, // Mon -> week of Sun 2025-02-02
];

describe("toSeries", () => {
  it("day: one point per day (value = count)", () => {
    expect(toSeries(days, "day")).toEqual([
      { date: "2025-01-01", value: 2 },
      { date: "2025-01-02", value: 3 },
      { date: "2025-01-08", value: 5 },
      { date: "2025-02-03", value: 1 },
    ]);
  });

  it("month: sums per calendar month", () => {
    expect(toSeries(days, "month")).toEqual([
      { date: "2025-01-01", value: 10 },
      { date: "2025-02-01", value: 1 },
    ]);
  });

  it("week: groups by the Sunday that starts the week", () => {
    expect(toSeries(days, "week")).toEqual([
      { date: "2024-12-29", value: 5 },
      { date: "2025-01-05", value: 5 },
      { date: "2025-02-02", value: 1 },
    ]);
  });

  it("year: sums per calendar year", () => {
    expect(toSeries(days, "year")).toEqual([
      { date: "2025-01-01", value: 11 },
    ]);
  });

  it("handles empty input and sorts unsorted input", () => {
    expect(toSeries([], "month")).toEqual([]);
    expect(
      toSeries(
        [
          { date: "2025-03-01", count: 1 },
          { date: "2025-01-01", count: 2 },
        ],
        "month",
      ),
    ).toEqual([
      { date: "2025-01-01", value: 2 },
      { date: "2025-03-01", value: 1 },
    ]);
  });
});
