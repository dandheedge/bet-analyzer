import { test, expect } from "bun:test";
import {
  impliedProbability,
  devigTwoOutcome,
  devigThreeOutcome,
  analyzeMarket,
  expectedValue,
} from "./index.ts";

const round6 = (n: number) => +n.toFixed(6);

test("devigTwoOutcome: fair probs sum to 1 with vig removed", () => {
  const { fairProbA, fairProbB } = devigTwoOutcome(1.9, 1.9);
  expect(round6(fairProbA + fairProbB)).toBe(1);
  expect(fairProbA).toBeCloseTo(0.5, 5);
  expect(fairProbB).toBeCloseTo(0.5, 5);
});

test("devigTwoOutcome: no vig passes implied through", () => {
  // 2.0 / 2.0 → implied 0.5 / 0.5, sum 1.0, vig 0
  const { fairProbA, fairProbB } = devigTwoOutcome(2.0, 2.0);
  expect(fairProbA).toBeCloseTo(0.5, 5);
  expect(fairProbB).toBeCloseTo(0.5, 5);
});

test("devigThreeOutcome: fair probs sum to 1", () => {
  const { fairHome, fairDraw, fairAway } = devigThreeOutcome(2.9, 3.5, 2.05);
  expect(round6(fairHome + fairDraw + fairAway)).toBe(1);
  // home is longest price → lowest fair prob; away shortest → highest
  expect(fairHome).toBeLessThan(fairAway);
});

test("devigThreeOutcome: symmetric odds give equal thirds", () => {
  const { fairHome, fairDraw, fairAway } = devigThreeOutcome(3.0, 3.0, 3.0);
  expect(fairHome).toBeCloseTo(1 / 3, 4);
  expect(fairDraw).toBeCloseTo(1 / 3, 4);
  expect(fairAway).toBeCloseTo(1 / 3, 4);
});

test("analyzeMarket without fairProbability returns no EV/Kelly", () => {
  const a = analyzeMarket(2.0);
  expect(a.impliedProbability).toBeCloseTo(0.5, 5);
  expect(a.ev).toBeUndefined();
  expect(a.kellyFraction).toBeUndefined();
  expect(a.recommendedStakeBand).toBe("none");
});

test("analyzeMarket with fairProbability computes real EV + Kelly", () => {
  // fair 0.55, odds 2.0 → EV = 0.55*2 - 1 = 0.10 (10% edge)
  const a = analyzeMarket(2.0, 0.55);
  expect(a.fairProbability).toBe(0.55);
  expect(a.ev).toBeCloseTo(0.1, 5);
  expect(a.kellyFraction).toBeGreaterThan(0);
  expect(a.recommendedStakeBand).not.toBe("none");
});

test("expectedValue: negative edge when fair < implied", () => {
  expect(expectedValue(0.4, 2.0)).toBeCloseTo(-0.2, 5); // 0.4*2 - 1
});

test("consensus devig: averaging two books' fair probs lands between them", () => {
  // Book A heavy home, Book B heavy away — consensus should sit between per-book estimates.
  const bookA = devigThreeOutcome(2.5, 3.5, 2.8);
  const bookB = devigThreeOutcome(3.2, 3.4, 2.2);
  const consensusHome = (bookA.fairHome + bookB.fairHome) / 2;
  expect(consensusHome).toBeGreaterThan(Math.min(bookA.fairHome, bookB.fairHome));
  expect(consensusHome).toBeLessThan(Math.max(bookA.fairHome, bookB.fairHome));
});

test("impliedProbability: clamps odds <= 1 to 1", () => {
  expect(impliedProbability(1)).toBe(1);
  expect(impliedProbability(0.5)).toBe(1);
});
