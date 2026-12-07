import { expect, test } from "bun:test";
import { ageLabel, groupThreads, retag } from "../src/lib/thread-model.js";

const me = new Set(["hi@acme.example"]);
const msg = (id, author, date, subject = "Báo giá", tags = []) => ({
  id, headerMessageId: `m${id}@x`, author, date, subject, tags, read: true, recipients: ["hi@acme.example"],
});

test("groups by normalized subject and sorts by time", () => {
  const t = groupThreads([
    msg(2, "Tri <hi@acme.example>", "2026-11-20T10:00:00Z", "Re: Báo giá"),
    msg(1, "Lisa <l@x.com>", "2026-11-20T09:00:00Z"),
    msg(3, "Bob <b@y.com>", "2026-11-21T09:00:00Z", "Other"),
  ], me);
  expect(t.map((x) => x.subject)).toEqual(["Other", "Báo giá"]);
  expect(t[1].messages.map((m) => m.id)).toEqual([1, 2]);
});

test("untagged: last from me = waiting, last inbound = open", () => {
  const [t] = groupThreads([msg(1, "Lisa <l@x.com>", "2026-11-20T09:00:00Z"), msg(2, "hi@acme.example", "2026-11-20T10:00:00Z")], me);
  expect(t.status).toBe("waiting");
  const [u] = groupThreads([msg(1, "Lisa <l@x.com>", "2026-11-20T09:00:00Z")], me);
  expect(u.status).toBe("open");
});

test("done tag holds until a newer inbound reopens it", () => {
  const done = msg(1, "Lisa <l@x.com>", "2026-11-20T09:00:00Z", "Báo giá", ["desk-done"]);
  expect(groupThreads([done], me)[0].status).toBe("done");
  const later = msg(2, "Lisa <l@x.com>", "2026-11-22T09:00:00Z", "Re: Báo giá");
  expect(groupThreads([done, later], me)[0].status).toBe("open");
});

test("dedupes the same Message-ID seen in two folders", () => {
  const a = msg(1, "Lisa <l@x.com>", "2026-11-20T09:00:00Z");
  const [t] = groupThreads([a, { ...a, id: 99 }], me);
  expect(t.messages.length).toBe(1);
});

test("retag swaps status tags and keeps others", () => {
  expect(retag(["$label1", "desk-open"], "done")).toEqual(["$label1", "desk-done"]);
});

test("ageLabel", () => {
  const now = Date.parse("2026-11-24T12:00:00Z");
  expect(ageLabel(now - 5 * 60000, now)).toBe("5m");
  expect(ageLabel(now - 3 * 3600000, now)).toBe("3h");
  expect(ageLabel(now - 3 * 86400000, now)).toBe("3d");
});
