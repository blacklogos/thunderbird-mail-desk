// Channels defined by who the mail was sent to, not by folder: works on any provider
// with only an Inbox. Pure functions; plain objects shaped like MessageHeader.

import { parseAddress } from "./mail-text.js";

const lower = (s) => String(s || "").trim().toLowerCase();

// A rule is { recipients: ["tri@mtri.me"], domains: ["acme.example"] }.
export function normalizeMatch(match = {}) {
  const uniq = (xs) => [...new Set((xs || []).map(lower).filter(Boolean))];
  return {
    recipients: uniq(match.recipients).filter((a) => a.includes("@")),
    domains: uniq((match.domains || []).map((d) => lower(d).replace(/^\*?@/, ""))).filter((d) => d.includes(".")),
  };
}

// Every address the message was sent to (To + Cc), lower case.
export function recipientEmails(msg) {
  return [...(msg.recipients || []), ...(msg.ccList || [])].map((r) => parseAddress(r).email).filter(Boolean);
}

export function matchesRule(msg, match) {
  const m = normalizeMatch(match);
  return recipientEmails(msg).some((a) => m.recipients.includes(a) || m.domains.includes(a.split("@")[1]));
}

// Trash, junk and drafts never feed a channel.
const SKIP_FOLDERS = ["trash", "junk", "drafts", "templates", "outbox"];
export const isSkippedFolder = (msg) => (msg.folder?.specialUse || []).some((u) => SKIP_FOLDERS.includes(u));

// Newsletter / bulk mail: the headers mailing tools must set. Keys are lower case.
export function isBulkHeaders(headers = {}) {
  const h = (k) => [].concat(headers[k] || []).join(" ").toLowerCase();
  return Boolean(h("list-unsubscribe") || h("list-id")) || /\b(bulk|list)\b/.test(h("precedence"));
}

// Wizard step 2: addresses this person receives mail at, besides each account's main
// address. Addresses that already have a send identity are certainly theirs: listed
// first and marked `identity`. Notification senders (noreply) and Cc'd one-offs drop
// out; public mail domains are never offered as a whole-domain rule.
const NOREPLY = /(^|[.+_-])(no-?reply|do-?not-?reply|notifications?|mailer-daemon)([.+_-]|@|$)|@noreply\./;
const PUBLIC_DOMAINS = new Set(["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "yahoo.com", "icloud.com", "proton.me"]);

export function suggestAliases(messages, accountEmails, identities = [], limit = 12) {
  const own = new Set([...accountEmails].map(lower));
  const ids = new Set([...identities].map(lower).filter((e) => !own.has(e)));
  const counts = new Map([...ids].map((e) => [e, 0]));
  for (const msg of messages) {
    if (isSkippedFolder(msg)) continue;
    for (const a of new Set(recipientEmails(msg))) if (!own.has(a) && !NOREPLY.test(a)) counts.set(a, (counts.get(a) || 0) + 1);
  }
  const ranked = [...counts].map(([email, count]) => ({ email, count, identity: ids.has(email) }));
  const addresses = [
    ...ranked.filter((a) => a.identity).sort((a, b) => b.count - a.count),
    ...ranked.filter((a) => !a.identity && a.count >= 3).sort((a, b) => b.count - a.count).slice(0, limit),
  ];
  const byDomain = new Map();
  for (const { email, count } of addresses) {
    const d = email.split("@")[1];
    if (PUBLIC_DOMAINS.has(d)) continue;
    const e = byDomain.get(d) || { domain: d, count: 0, addresses: 0 };
    e.count += count;
    e.addresses += 1;
    byDomain.set(d, e);
  }
  return { addresses, domains: [...byDomain.values()].filter((d) => d.addresses > 1) };
}

// Network-free newsletter guess, used before (and instead of) reading headers:
// an automated-looking address, or a sender with 3+ threads I never answered.
const BULK_LOCAL = /^(no-?reply|do-?not-?reply|news(letter)?s?|digest|updates?|notifications?|mailer|marketing|promo(tions?)?|offers?|deals|community|bounce)([.+_-]|$)/;
const BULK_HOST = /^(e\d*|em|em-s|email|emails|mail|mailer|mailing|news|newsletter|updates?|info|marketing|mg|send|smailer\d*|ses)\./;

export function looksAutomated(email) {
  const [local = "", host = ""] = lower(email).split("@");
  return BULK_LOCAL.test(local) || (host.split(".").length > 2 && BULK_HOST.test(host));
}

// threads: [{ counterpart: { email }, messages, lastInbound }]; isMine(msg) tells my mail.
export function oneWaySenders(threads, isMine, min = 3) {
  const stats = new Map();
  for (const t of threads) {
    const s = lower(t.counterpart?.email);
    if (!s || !t.lastInbound) continue;
    const e = stats.get(s) || { threads: 0, replied: false };
    e.threads += 1;
    e.replied ||= t.messages.some(isMine);
    stats.set(s, e);
  }
  return new Set([...stats].filter(([, e]) => e.threads >= min && !e.replied).map(([s]) => s));
}
