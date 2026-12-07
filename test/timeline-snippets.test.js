import { expect, test } from "bun:test";
import { dayLabel, initials, withDayDividers } from "../src/lib/timeline-items.js";
import { fillSnippet, matchSnippets, newSnippet, snippetQuery } from "../src/lib/snippets.js";

const now = new Date(2026, 10, 24, 15);

test("dayLabel: today, yesterday, date, other year", () => {
  expect(dayLabel(new Date(2026, 10, 24, 1), now)).toBe("Hôm nay");
  expect(dayLabel(new Date(2026, 10, 23, 23), now)).toBe("Hôm qua");
  expect(dayLabel(new Date(2026, 10, 6), now)).toBe("6 thg 11");
  expect(dayLabel(new Date(2025, 0, 2), now)).toBe("2 thg 1, 2025");
});

test("withDayDividers inserts one divider per day", () => {
  const items = [{ date: new Date(2026, 10, 23, 9) }, { date: new Date(2026, 10, 23, 18) }, { date: new Date(2026, 10, 24, 8) }];
  expect(withDayDividers(items, now).map((x) => x.day || "m")).toEqual(["Hôm qua", "m", "m", "Hôm nay", "m"]);
});

test("initials", () => {
  expect(initials("Võ Minh Trí")).toBe("VT");
  expect(initials("Dan at SimpleBits®")).toBe("DS");
  expect(initials("GitHub")).toBe("G");
  expect(initials("")).toBe("?");
});

test("snippets: query, scope, fill", () => {
  expect(snippetQuery("/bao")).toBe("bao");
  expect(snippetQuery("/")).toBe("");
  expect(snippetQuery("hi /bao")).toBe(null);
  const list = [{ name: "Báo giá", text: "", channelId: "rule:mtri-me" }, { name: "Cảm ơn", text: "" }, { name: "Báo lỗi", text: "", channelId: "rule:other" }];
  expect(matchSnippets(list, "", "rule:mtri-me").map((s) => s.name)).toEqual(["Báo giá", "Cảm ơn"]);
  expect(matchSnippets(list, "cảm", "rule:mtri-me").map((s) => s.name)).toEqual(["Cảm ơn"]);
  expect(fillSnippet("Chào {tên},", { name: "Võ Minh Trí" })).toBe("Chào Trí,");
  expect(fillSnippet("Chào {tên},", { name: "Tri Vo" })).toBe("Chào Tri,");
  expect(fillSnippet("Chào {tên},", { name: "Nguyen Duc Hai" })).toBe("Chào Hai,");
  expect(fillSnippet("Chào {tên},", { name: "Dan at SimpleBits®" })).toBe("Chào Dan,");
  expect(fillSnippet("Chào {tên},", { name: "someone@gmail.com" })).toBe("Chào bạn,");
  expect(fillSnippet("Chào {tên},", {})).toBe("Chào bạn,");
  expect(newSnippet("Cảm ơn anh\nđã gửi", "rule:x", 5)).toEqual({ id: "s5", name: "Cảm ơn anh", text: "Cảm ơn anh\nđã gửi", channelId: "rule:x" });
});

test("snippet search ignores Vietnamese tone marks", () => {
  const list = [{ name: "Chào {tên},", text: "" }, { name: "Đặt lịch", text: "" }];
  expect(matchSnippets(list, "cha", null).map((s) => s.name)).toEqual(["Chào {tên},"]);
  expect(matchSnippets(list, "dat", null).map((s) => s.name)).toEqual(["Đặt lịch"]);
});
