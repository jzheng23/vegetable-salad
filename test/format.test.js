import test from "node:test";
import assert from "node:assert/strict";
import { formatClock, formatExact, formatScore, hudNumberClass } from "../src/ui/format.js";

test("scores stay exact below one million and compact above it", () => {
  assert.equal(formatScore(0), "0");
  assert.equal(formatScore(6750), "6,750");
  assert.equal(formatScore(999999), "999,999");
  assert.equal(formatExact(999999), "999,999");
  assert.equal(formatScore(1000000), "1M");
  assert.equal(formatScore(1234567), "1.2M");
  assert.equal(formatExact(1234567), "1,234,567");
  assert.equal(formatScore(2500000000), "2.5B");
});

test("HUD numbers shorten their font-size class for long values", () => {
  assert.equal(hudNumberClass("6,750"), "");
  assert.equal(hudNumberClass("99,999"), "");
  assert.equal(hudNumberClass("999,999"), "is-long");
  assert.equal(hudNumberClass("1,234,567"), "is-very-long");
  assert.equal(hudNumberClass("123,456,789"), "is-huge");
});

test("the default timer reads 15:00 and shorter times are zero-padded", () => {
  assert.equal(formatClock(15 * 60), "15:00");
  assert.equal(formatClock(59), "00:59");
  assert.equal(formatClock(4), "00:04");
  assert.equal(formatClock(0), "00:00");
  assert.equal(formatClock(3600), "60:00");
  assert.equal(formatClock(-20), "00:00");
});
