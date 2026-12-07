import { expect, test } from "bun:test";
import { applyView, mergeThreads, smartView } from "../src/lib/smart-views.js";

const H = 3600000, now = Date.UTC(2026, 10, 24, 12);
const t = (key, status, inboundHoursAgo, extra = {}) => ({
  key, status, messages: [{}], lastDate: now - inboundHoursAgo * H, lastInbound: { date: new Date(now - inboundHoursAgo * H) }, ...extra,
});

test("Chờ trả lời: open only, oldest wait first, newsletters out", () => {
  const ts = [t("a", "open", 2), t("b", "open", 30), t("c", "waiting", 50), t("d", "open", 99, { bulk: true })];
  expect(applyView(smartView("smart:awaiting"), ts, now).map((x) => x.key)).toEqual(["b", "a"]);
});

test("Quá 24 giờ and Sắp nguội use their thresholds", () => {
  const ts = [t("a", "open", 2), t("b", "open", 30), t("c", "waiting", 80), t("d", "waiting", 20)];
  expect(applyView(smartView("smart:overdue"), ts, now).map((x) => x.key)).toEqual(["b"]);
  expect(applyView(smartView("smart:stale"), ts, now).map((x) => x.key)).toEqual(["c"]);
});

test("Vừa xong: done in the last 7 days, newest first", () => {
  const ts = [t("a", "done", 10), t("b", "done", 24 * 8), t("c", "done", 1)];
  expect(applyView(smartView("smart:resolved"), ts, now).map((x) => x.key)).toEqual(["c", "a"]);
});

test("mergeThreads dedupes by key and keeps the fuller copy", () => {
  const short = { key: "x", messages: [1] }, long = { key: "x", messages: [1, 2] };
  expect(mergeThreads([[short], [long, { key: "y", messages: [] }]])).toEqual([long, { key: "y", messages: [] }]);
});

test("snoozed threads only show in Đang hoãn", () => {
  const ts = [t("a", "open", 30, { snoozed: now + H }), t("b", "open", 30)];
  expect(applyView(smartView("smart:awaiting"), ts, now).map((x) => x.key)).toEqual(["b"]);
  expect(applyView(smartView("smart:snoozed"), ts, now).map((x) => x.key)).toEqual(["a"]);
});
