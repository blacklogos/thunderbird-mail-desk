// Groups message headers into threads and derives ticket status.
// Pure: input is plain objects shaped like Thunderbird MessageHeader.

import { normalizeSubject, parseAddress } from "./mail-text.js";

export const STATUSES = ["open", "waiting", "done"];
export const STATUS_TAG = { open: "desk-open", waiting: "desk-waiting", done: "desk-done" };
const TAG_TO_STATUS = Object.fromEntries(Object.entries(STATUS_TAG).map(([s, t]) => [t, s]));

export function isFromMe(msg, myEmails) {
  return myEmails.has(parseAddress(msg.author).email);
}

const time = (msg) => new Date(msg.date).getTime();

export function groupThreads(messages, myEmails) {
  const byKey = new Map();
  for (const msg of messages) {
    const subject = normalizeSubject(msg.subject);
    const key = subject.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, { key, subject, messages: [] });
    byKey.get(key).messages.push(msg);
  }
  const threads = [...byKey.values()].map((t) => {
    t.messages.sort((a, b) => time(a) - time(b));
    // Dedupe the same mail seen twice (e.g. Sent copy + label copy).
    const seen = new Set();
    t.messages = t.messages.filter((m) => {
      const id = m.headerMessageId || m.id;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    const last = t.messages[t.messages.length - 1];
    const inbound = t.messages.filter((m) => !isFromMe(m, myEmails));
    t.lastDate = time(last);
    t.lastInbound = inbound.length ? inbound[inbound.length - 1] : null;
    t.lastFromMe = isFromMe(last, myEmails);
    t.unread = t.messages.some((m) => !m.read);
    t.counterpart = t.lastInbound ? parseAddress(t.lastInbound.author) : parseAddress((last.recipients || [])[0] || "");
    t.status = threadStatus(t, myEmails);
    return t;
  });
  return threads.sort((a, b) => b.lastDate - a.lastDate);
}

// Rules:
// 1. Newest message carrying a desk-* tag sets the status.
// 2. An inbound mail newer than that tagged message reopens the thread.
// 3. No tag at all: last message from me = waiting, otherwise open.
export function threadStatus(thread, myEmails) {
  let tagged = null;
  for (const m of thread.messages) {
    const s = (m.tags || []).map((t) => TAG_TO_STATUS[t]).find(Boolean);
    if (s) tagged = { status: s, at: time(m) };
  }
  if (tagged) {
    const newerInbound = thread.messages.some((m) => time(m) > tagged.at && !isFromMe(m, myEmails));
    return newerInbound ? "open" : tagged.status;
  }
  return thread.lastFromMe ? "waiting" : "open";
}

// New tag list for one message when the thread moves to `status`.
export function retag(tags = [], status) {
  const kept = tags.filter((t) => !TAG_TO_STATUS[t]);
  return [...kept, STATUS_TAG[status]];
}

export function ageLabel(ms, now = Date.now()) {
  const mins = Math.max(0, Math.round((now - ms) / 60000));
  if (mins < 60) return `${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}
