import { expect, test } from "bun:test";
import { issueUrl, otherThreads } from "../src/lib/contact.js";

test("otherThreads drops the open thread and keeps the newest", () => {
  const ts = [{ key: "a", lastDate: 1 }, { key: "b", lastDate: 3 }, { key: "c", lastDate: 2 }];
  expect(otherThreads(ts, "b", 2).map((t) => t.key)).toEqual(["c", "a"]);
});

test("issueUrl prefills title and a quoted body, never the email address", () => {
  const url = new URL(issueUrl("blacklogos/bearly", { subject: "App crash khi mở", senderName: "Hà", date: new Date(2026, 10, 24), excerpt: "Bấm vào thì tắt\nmáy iPhone 15" }));
  expect(url.pathname).toBe("/blacklogos/bearly/issues/new");
  expect(url.searchParams.get("title")).toBe("App crash khi mở");
  expect(url.searchParams.get("body")).toBe("Từ mail của Hà, 24/11/2026.\n\n> Bấm vào thì tắt\n> máy iPhone 15");
  expect(() => issueUrl("not a repo", { subject: "x" })).toThrow("chủ/tên");
});
