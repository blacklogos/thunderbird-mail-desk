import { describe, expect, test } from "bun:test";
import { extractBody, htmlToText, normalizeSubject, parseAddress, stripQuoted } from "../src/lib/mail-text.js";

describe("normalizeSubject", () => {
  test("strips stacked EN and VN prefixes", () => {
    expect(normalizeSubject("Re: Fwd: RE: Báo giá")).toBe("Báo giá");
    expect(normalizeSubject("Trả lời: TL: Hợp đồng")).toBe("Hợp đồng");
    expect(normalizeSubject("Re[2]: Hello")).toBe("Hello");
  });
  test("keeps an empty subject readable", () => {
    expect(normalizeSubject("")).toBe("(no subject)");
  });
});

describe("stripQuoted", () => {
  test("cuts Gmail EN quote header and > lines", () => {
    const t = "Thanks, see you Friday.\n\nOn Mon, Nov 23, 2026 at 9:00 AM Lisa <l@x.com> wrote:\n> old text";
    expect(stripQuoted(t)).toBe("Thanks, see you Friday.");
  });
  test("cuts Vietnamese quote header", () => {
    expect(stripQuoted("Ok anh.\nVào Th 2, 23 thg 11, 2026 lúc 09:00 Lisa đã viết:\n> cũ")).toBe("Ok anh.");
  });
  test("cuts wrapped On ... wrote header", () => {
    expect(stripQuoted("Yes\n\nOn Mon, Nov 23, 2026 Lisa <l@x.com>\nwrote:\n> a")).toBe("Yes");
  });
  test("drops signature", () => {
    expect(stripQuoted("Hi\n-- \nTri Vo\nCC4")).toBe("Hi");
  });
});

describe("htmlToText", () => {
  test("breaks, entities, and gmail_quote removal", () => {
    const html = '<div>Hello&nbsp;<b>Tri</b><br>Line 2 &amp; more</div><div class="gmail_quote">old</div>';
    expect(htmlToText(html)).toBe("Hello Tri\nLine 2 & more");
  });
  test("drops blockquote history", () => {
    expect(htmlToText("<p>New</p><blockquote>Old</blockquote>")).toBe("New");
  });
});

describe("extractBody", () => {
  test("prefers text/plain inside multipart/alternative", () => {
    const part = { contentType: "multipart/alternative", parts: [
      { contentType: "text/plain", body: "Plain hi\n> q" },
      { contentType: "text/html", body: "<p>Html hi</p>" },
    ] };
    expect(extractBody(part)).toBe("Plain hi");
  });
  test("falls back to html", () => {
    expect(extractBody({ contentType: "text/html", body: "<p>Only html</p>" })).toBe("Only html");
  });
});

test("parseAddress", () => {
  expect(parseAddress('"Tri Vo" <Tri@MTRI.me>')).toEqual({ name: "Tri Vo", email: "tri@mtri.me" });
  expect(parseAddress("a@b.com")).toEqual({ name: "a@b.com", email: "a@b.com" });
});

test("bodyFromTextParts prefers plain, falls back to html", async () => {
  const { bodyFromTextParts } = await import("../src/lib/mail-text.js");
  expect(bodyFromTextParts([{ contentType: "text/html", content: "<p>Xin chào</p>" }, { contentType: "text/plain", content: "Plain thắng" }])).toBe("Plain thắng");
  expect(bodyFromTextParts([{ contentType: "text/html", content: "<div>Chỉ có html</div>" }])).toBe("Chỉ có html");
});
