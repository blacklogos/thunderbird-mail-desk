// All Thunderbird API access for the desk page lives here.

import { bodyFromTextParts, extractBody, normalizeSubject, parseAddress } from "../lib/mail-text.js";
import { groupThreads, isFromMe, retag } from "../lib/thread-model.js";
import { mapLimit, withTimeout } from "../lib/map-limit.js";
import { CHAT_TAG, tagThreadAsChat, untaggedMembers, withChatTag } from "../lib/chat-tag.js";

export const convertToChat = tagThreadAsChat;

const DAYS = 90;
const MAX_MESSAGES = 1500;

export async function loadIdentities() {
  const accounts = await browser.accounts.list(false);
  const byEmail = new Map();
  for (const a of accounts) for (const id of a.identities || []) byEmail.set(id.email.toLowerCase(), id.id);
  return byEmail; // email -> identityId
}

// Favorite folders: the old channel source, now offered by the wizard as folder channels.
export async function loadFavoriteFolders() {
  const favs = await browser.folders.query({ isFavorite: true });
  return favs
    .filter((f) => !(f.specialUse || []).length)
    .map((f) => ({ id: f.id, name: f.name, path: f.path }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

export async function queryAll(queryInfo, max = MAX_MESSAGES) {
  const out = [];
  let page = await browser.messages.query({ ...queryInfo, messagesPerPage: 500 });
  out.push(...page.messages);
  while (page.id && out.length < max) {
    page = await browser.messages.continueList(page.id);
    out.push(...page.messages);
  }
  return out;
}

let sentCache = null;
export async function loadSent(fromDate) {
  if (sentCache) return sentCache;
  const [sent] = await browser.folders.query({ specialUse: ["sent"] });
  sentCache = sent ? await queryAll({ folderId: sent.id, fromDate }) : [];
  return sentCache;
}

const resetHooks = [];
export const onReset = (fn) => resetHooks.push(fn);
export function resetCaches() {
  sentCache = null;
  for (const fn of resetHooks) fn();
}

// Virtual channel: every thread turned into a chat, from any folder, any age.
export const CHATS_CHANNEL = { id: "chats", name: "★ Chats", path: "", virtual: true };

// Pull new replies into existing chats: anything with the same subject since the
// thread's last message that is not tagged yet (e.g. a reply that hit Inbox).
async function absorbNewReplies(threads) {
  let added = 0;
  for (const t of threads) {
    const since = new Date(t.lastDate - 86400000);
    const page = await browser.messages.query({ subject: t.subject, fromDate: since, messagesPerPage: 200 });
    for (const m of untaggedMembers(t.subject, page.messages)) {
      await browser.messages.update(m.id, { tags: withChatTag(m.tags) });
      added++;
    }
  }
  return added;
}

async function loadChatThreads(myEmails) {
  const tagged = () => queryAll({ tags: { tags: { [CHAT_TAG]: true }, mode: "all" } });
  let msgs = await tagged();
  if (await absorbNewReplies(groupThreads(msgs, myEmails))) msgs = await tagged();
  return groupThreads(msgs, myEmails).map((t) => ({ ...t, isChat: true }));
}

export const sinceDate = () => new Date(Date.now() - DAYS * 86400000);

// Inbound mail + my replies pulled from Sent by subject (Gmail filters do not label
// my own replies, and an alias rule never matches mail I sent), grouped into threads.
export async function threadsWithReplies(inbox, myEmails) {
  const sent = await loadSent(sinceDate());
  const threads = groupThreads(inbox, myEmails);
  const keys = new Set(threads.map((t) => t.key));
  const sentMatches = sent.filter((m) => keys.has(normalizeSubject(m.subject).toLowerCase()));
  return sentMatches.length ? groupThreads([...inbox, ...sentMatches], myEmails) : threads;
}

export async function loadFolderThreads(folderId, myEmails) {
  return threadsWithReplies(await queryAll({ folderId, fromDate: sinceDate() }), myEmails);
}

export const loadChats = loadChatThreads;

const bodyCache = new Map();
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function readBody(messageId) {
  try {
    return extractBody(await withTimeout(browser.messages.getFull(messageId, { decodeContent: true }), 20000));
  } catch (e) {
    // getFull fails on big IMAP mail (attachments fetched on demand): the text parts still load.
    console.warn("[mail-desk] getFull failed, using text parts", messageId, e);
    return bodyFromTextParts(await withTimeout(browser.messages.listInlineTextParts(messageId), 20000));
  }
}

// A busy IMAP connection makes reads fail now and then: try once more, then any
// other copy of the same mail (Gmail shows one mail in several folders).
export async function loadBody(messageId) {
  if (!bodyCache.has(messageId)) {
    let text;
    try {
      text = await readBody(messageId);
    } catch (first) {
      await pause(600);
      text = await readBody(messageId).catch(async () => {
        const m = await browser.messages.get(messageId);
        const copies = m.headerMessageId ? (await browser.messages.query({ headerMessageId: m.headerMessageId })).messages : [];
        for (const c of copies.filter((x) => x.id !== messageId)) {
          try { return await readBody(c.id); } catch {}
        }
        throw first;
      });
    }
    bodyCache.set(messageId, text);
  }
  return bodyCache.get(messageId);
}

export async function setStatus(thread, status) {
  for (const m of thread.messages) {
    const tags = retag(m.tags, status);
    await browser.messages.update(m.id, { tags });
    m.tags = tags;
  }
}

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Opens Thunderbird's own reply window with the draft text on top. Never sends.
export async function openReply(thread, text, identities) {
  const target = thread.lastInbound || thread.messages[thread.messages.length - 1];
  const to = (target.recipients || []).concat(target.ccList || []).map((r) => parseAddress(r).email);
  const identityId = to.map((e) => identities.get(e)).find(Boolean);
  const tab = await browser.compose.beginReply(target.id, "replyToSender", identityId ? { identityId } : {});
  if (!text.trim()) return tab;
  const details = await browser.compose.getComposeDetails(tab.id);
  if (details.isPlainText) {
    await browser.compose.setComposeDetails(tab.id, { plainTextBody: `${text}\n\n${details.plainTextBody || ""}` });
  } else {
    const html = `<p>${escapeHtml(text).replace(/\n/g, "<br>")}</p>`;
    await browser.compose.setComposeDetails(tab.id, { body: details.body.replace(/<body([^>]*)>/i, `<body$1>${html}`) });
  }
  return tab;
}

// One bubble per mail. Two reads at a time: a burst of parallel IMAP fetches makes
// some of them fail with "Error reading message N".
export const loadBubbles = (thread, myEmails) => mapLimit(thread.messages, 2, async (m) => ({
  id: m.id,
  mine: isFromMe(m, myEmails),
  author: parseAddress(m.author).name,
  from: m.author,
  to: m.recipients || [],
  cc: m.ccList || [],
  date: m.date,
  ...(await loadBody(m.id).then((text) => ({ text }), (e) => ({ unread: true, text: `(không đọc được nội dung: ${e?.message || e}. Bấm Mở mail gốc)` }))),
}));
