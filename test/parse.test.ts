import { describe, it, expect } from "vitest";
import { parseContributionsHtml, validateUsername, ChartError } from "../src/github";

// Mirrors real GitHub markup: within <td>, data-date precedes id; within
// <tool-tip>, `for` is not the first attribute. Includes a zero-count and a
// comma-formatted count.
const HTML = `
<table>
<tr>
<td tabindex="0" data-ix="0" data-date="2025-01-05" id="contribution-day-component-0-0" data-level="1" style="width:10px"></td>
<td tabindex="0" data-ix="1" data-date="2025-01-12" id="contribution-day-component-0-1" data-level="0"></td>
<td tabindex="0" data-ix="2" data-date="2025-01-19" id="contribution-day-component-0-2" data-level="4"></td>
<td class="ContributionCalendar-day" style="width:10px"></td>
</tr>
</table>
<tool-tip style="x" id="tt1" for="contribution-day-component-0-0" popover="manual" class="sr-only">6 contributions on January 5th.</tool-tip>
<tool-tip id="tt2" for="contribution-day-component-0-1" class="sr-only">No contributions on January 12th.</tool-tip>
<tool-tip id="tt3" for="contribution-day-component-0-2" class="sr-only">1,234 contributions on January 19th.</tool-tip>
`;

describe("parseContributionsHtml", () => {
  it("joins each day cell to its exact count", () => {
    expect(parseContributionsHtml(HTML)).toEqual([
      { date: "2025-01-05", count: 6 },
      { date: "2025-01-12", count: 0 },
      { date: "2025-01-19", count: 1234 },
    ]);
  });

  it("ignores padding cells without a data-date", () => {
    expect(parseContributionsHtml('<td class="x"></td>')).toEqual([]);
  });

  it("returns days sorted ascending by date", () => {
    const dates = parseContributionsHtml(HTML).map((d) => d.date);
    expect(dates).toEqual([...dates].sort());
  });
});

describe("validateUsername", () => {
  it("accepts valid logins", () => {
    expect(() => validateUsername("torvalds")).not.toThrow();
    expect(() => validateUsername("a-b-1")).not.toThrow();
    expect(() => validateUsername("A9")).not.toThrow();
  });

  it("rejects empty and malformed logins", () => {
    expect(() => validateUsername("")).toThrow(ChartError);
    expect(() => validateUsername("-bad")).toThrow();
    expect(() => validateUsername("bad-")).toThrow();
    expect(() => validateUsername("a--b")).toThrow();
    expect(() => validateUsername("has space")).toThrow();
    expect(() => validateUsername("a".repeat(40))).toThrow();
  });
});
