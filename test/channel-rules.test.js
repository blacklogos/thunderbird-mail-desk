import { expect, test } from "bun:test";
import { isBulkHeaders, matchesRule, normalizeMatch, suggestAliases } from "../src/lib/channel-rules.js";
import { validateConfig, slug } from "../src/lib/desk-config.js";

const msg = (to, cc = [], specialUse = []) => ({ recipients: to, ccList: cc, folder: { specialUse } });

test("normalizeMatch lowercases, dedupes and strips *@", () => {
  expect(normalizeMatch({ recipients: ["Tri@MTri.me", "tri@mtri.me", "nope"], domains: ["*@ACME.example", "@x.io", "bad"] }))
    .toEqual({ recipients: ["tri@mtri.me"], domains: ["acme.example", "x.io"] });
});

test("matchesRule by exact address or by domain, To and Cc", () => {
  expect(matchesRule(msg(["Tri <TRI@mtri.me>"]), { recipients: ["tri@mtri.me"] })).toBe(true);
  expect(matchesRule(msg(["a@b.com"], ["sales@acme.example"]), { domains: ["acme.example"] })).toBe(true);
  expect(matchesRule(msg(["x@notacme.example"]), { domains: ["acme.example"] })).toBe(false);
  expect(matchesRule(msg(["tri@mtri.me.evil.com"]), { recipients: ["tri@mtri.me"] })).toBe(false);
});

test("isBulkHeaders reads list headers and precedence", () => {
  expect(isBulkHeaders({ "list-unsubscribe": ["<mailto:x>"] })).toBe(true);
  expect(isBulkHeaders({ precedence: ["bulk"] })).toBe(true);
  expect(isBulkHeaders({ from: ["a@b.c"], subject: ["Báo giá"] })).toBe(false);
});

test("suggestAliases: identities first and ticked, noreply and public domains dropped, trash skipped", () => {
  const ms = [
    ...Array(5).fill(msg(["sales@acme.example"])), ...Array(3).fill(msg(["dmarc@acme.example"])),
    ...Array(4).fill(msg(["me@gmail.com"])), ...Array(2).fill(msg(["once@x.io"])), ...Array(9).fill(msg(["junk@z.io"], [], ["trash"])),
    ...Array(6).fill(msg(["me+leads@gmail.com"])), ...Array(8).fill(msg(["me@gmail.com"], ["ci_activity@noreply.github.com", "no-reply@x.io"])),
  ];
  const s = suggestAliases(ms, ["me@gmail.com"], ["me@gmail.com", "hi@acme.example"]);
  expect(s.addresses).toEqual([
    { email: "hi@acme.example", count: 0, identity: true },
    { email: "me+leads@gmail.com", count: 6, identity: false },
    { email: "sales@acme.example", count: 5, identity: false },
    { email: "dmarc@acme.example", count: 3, identity: false },
  ]);
  expect(s.domains).toEqual([{ domain: "acme.example", count: 8, addresses: 3 }]);
});

test("validateConfig keeps rule and folder channels, rejects empty ones", () => {
  const c = validateConfig({ channels: [{ name: "Khách hàng", match: { domains: ["acme.example"] } }, { name: "Khách hàng", folderPath: "/Project/x" }] });
  expect(c.channels.map((x) => x.id)).toEqual(["rule:khach-hang", "folder:khach-hang"]);
  expect(() => validateConfig({ channels: [{ name: "Trống", match: {} }] })).toThrow("chưa có địa chỉ");
  expect(() => validateConfig("{}")).toThrow("không có danh sách kênh");
  expect(slug("Đối tác")).toBe("doi-tac");
});

test("looksAutomated: noreply-style local parts and sending subdomains", async () => {
  const { looksAutomated } = await import("../src/lib/channel-rules.js");
  expect(looksAutomated("theathletic@e1.theathletic.com")).toBe(true);
  expect(looksAutomated("no-reply@em-s.dropbox.com")).toBe(true);
  expect(looksAutomated("newsletters-noreply@linkedin.com")).toBe(true);
  expect(looksAutomated("hang@gmail.com")).toBe(false);
  expect(looksAutomated("advisor@broker.example")).toBe(false);
});

test("oneWaySenders: 3+ unanswered threads from one sender", async () => {
  const { oneWaySenders } = await import("../src/lib/channel-rules.js");
  const t = (email, mine = false) => ({ counterpart: { email }, lastInbound: {}, messages: [{ mine }] });
  const threads = [t("a@x.io"), t("a@x.io"), t("a@x.io"), t("b@y.io"), t("b@y.io"), t("b@y.io", true), t("c@z.io")];
  expect([...oneWaySenders(threads, (m) => m.mine)]).toEqual(["a@x.io"]);
});

test("validateConfig keeps a valid githubRepo and drops a bad one", async () => {
  const { validateConfig } = await import("../src/lib/desk-config.js");
  const c = validateConfig({ channels: [
    { name: "a", match: { recipients: ["a@x.io"] }, githubRepo: "owner/repo" },
    { name: "b", match: { recipients: ["b@x.io"] }, githubRepo: "nope" }] });
  expect(c.channels.map((x) => x.githubRepo)).toEqual(["owner/repo", undefined]);
});
