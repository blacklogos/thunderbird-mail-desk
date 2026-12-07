// "Turn a thread into a chat": a thread is every message whose normalized subject
// matches, in any folder. Membership is the Thunderbird tag `desk-chat`. Gmail IMAP
// does not keep custom keywords, so the tag lives only in this Thunderbird profile.

import { normalizeSubject } from "./mail-text.js";

export const CHAT_TAG = "desk-chat";

export const sameThread = (a, b) => normalizeSubject(a).toLowerCase() === normalizeSubject(b).toLowerCase();

export function withChatTag(tags = []) {
  return tags.includes(CHAT_TAG) ? tags : [...tags, CHAT_TAG];
}

// Pure: which of `candidates` belong to the thread of `subject` and still lack the tag.
export function untaggedMembers(subject, candidates) {
  return candidates.filter((m) => sameThread(m.subject, subject) && !(m.tags || []).includes(CHAT_TAG));
}

// Browser side: find all messages of the thread across the account and tag them.
// messages.query({subject}) is a substring match, so filter exactly afterwards.
export async function tagThreadAsChat(seed) {
  const subject = normalizeSubject(seed.subject);
  const found = [];
  let page = await browser.messages.query({ accountId: seed.folder?.accountId, subject, messagesPerPage: 500 });
  found.push(...page.messages);
  while (page.id && found.length < 2000) {
    page = await browser.messages.continueList(page.id);
    found.push(...page.messages);
  }
  const todo = untaggedMembers(subject, [seed, ...found.filter((m) => m.id !== seed.id)]);
  for (const m of todo) await browser.messages.update(m.id, { tags: withChatTag(m.tags) });
  return { subject, tagged: todo.length };
}
