import { beforeEach, describe, expect, it } from "vitest";
import { getHistory, goBackPath, pushPath } from "./navHistory";

const LIST = "/instructors";
const PROFILE = "/instructors/t1";
const PAY = "/instructors/t1?section=pay";

describe("navHistory", () => {
  beforeEach(() => localStorage.clear());

  it("drops the page the browser's Back left, so our Back button goes one further", () => {
    [LIST, PROFILE, PAY].forEach((path) => pushPath(path));
    pushPath(PROFILE, "POP");
    expect(getHistory()).toEqual([LIST, PROFILE]);
    expect(goBackPath()).toBe(LIST);
  });

  it("swaps a replaced entry instead of adding one", () => {
    [LIST, PROFILE].forEach((path) => pushPath(path));
    pushPath(PAY, "REPLACE");
    expect(getHistory()).toEqual([LIST, PAY]);
    pushPath(LIST, "REPLACE");
    expect(getHistory()).toEqual([LIST]);
  });

  it("adds a page reached with the browser's Forward", () => {
    [LIST, PROFILE].forEach((path) => pushPath(path));
    pushPath(PAY, "POP");
    expect(getHistory()).toEqual([LIST, PROFILE, PAY]);
  });
});
