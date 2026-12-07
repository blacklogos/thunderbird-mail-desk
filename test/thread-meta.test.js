import { expect, test } from "bun:test";
import { applyMeta, snoozeUntil, timeline } from "../src/lib/thread-meta.js";

const tue = new Date(2026, 10, 24, 15, 30).getTime(); // Tuesday afternoon, local time

test("snoozeUntil lands on 8:00 local", () => {
  expect(new Date(snoozeUntil("tomorrow", tue))).toEqual(new Date(2026, 10, 25, 8));
  expect(new Date(snoozeUntil("3d", tue))).toEqual(new Date(2026, 10, 27, 8));
  expect(new Date(snoozeUntil("monday", tue))).toEqual(new Date(2026, 10, 30, 8));
  const mon = new Date(2026, 10, 30, 9).getTime();
  expect(new Date(snoozeUntil("monday", mon))).toEqual(new Date(2026, 11, 7, 8)); // next week, not today
});

test("applyMeta hides snoozed threads and reports the ones that woke", () => {
  const ts = [{ key: "a" }, { key: "b" }, { key: "c" }];
  const woke = applyMeta(ts, { a: { snoozeUntil: tue + 1000 }, b: { snoozeUntil: tue - 1000, notes: [{ at: 1, text: "x" }] } }, tue);
  expect(ts.map((t) => [t.snoozed > 0, !!t.woke, t.notes.length])).toEqual([[true, false, 0], [false, true, 1], [false, false, 0]]);
  expect(woke).toEqual(["b"]);
});

test("timeline interleaves notes by date", () => {
  const out = timeline([{ id: 1, date: new Date(10) }, { id: 2, date: new Date(30) }], [{ at: 20, text: "gọi lại" }]);
  expect(out.map((x) => x.id ?? x.text)).toEqual([1, "gọi lại", 2]);
});

test("timeline places events too", () => {
  const out = timeline([{ id: 1, date: new Date(10) }], [], [{ at: 5, text: "Chuyển sang Waiting" }]);
  expect(out.map((x) => (x.event ? "e" : x.id))).toEqual(["e", 1]);
});
