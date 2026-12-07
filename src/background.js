// Registers the Mail Desk space, the status/chat tags and the "turn into chat"
// menu item, and tells the desk page when new mail arrives.

import { CHAT_TAG, tagThreadAsChat } from "./lib/chat-tag.js";

// Space names must match ^[a-zA-Z0-9_]+$ (TB schema), so no hyphen here.
const SPACE = "mail_desk";
const MENU_ID = "desk-to-chat";
const TAGS = [
  { key: "desk-open", tag: "Desk: Open", color: "#E5484D" },
  { key: "desk-waiting", tag: "Desk: Waiting", color: "#F5A524" },
  { key: "desk-done", tag: "Desk: Done", color: "#30A46C" },
  { key: CHAT_TAG, tag: "Desk: Chat", color: "#5865F2" },
];

// The desk page asks for this on load so it can jump to a freshly converted chat.
let pendingChat = null;

async function ensureSpace() {
  const [existing] = await browser.spaces.query({ name: SPACE });
  return existing || browser.spaces.create(SPACE, { url: "desk/desk.html" }, { title: "Mail Desk", defaultIcons: "icon.svg" });
}

async function ensureTags() {
  const have = new Set((await browser.messages.tags.list()).map((t) => t.key));
  for (const t of TAGS) {
    if (!have.has(t.key)) await browser.messages.tags.create(t.key, t.tag, t.color);
  }
}

async function ensureMenu() {
  await browser.menus.remove(MENU_ID).catch(() => {});
  browser.menus.create({ id: MENU_ID, title: "Chuyển thành chat (Mail Desk)", contexts: ["message_list"] });
}

browser.menus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== MENU_ID) return;
  const seeds = info.selectedMessages?.messages || [];
  let last = null;
  for (const seed of seeds) last = await tagThreadAsChat(seed);
  if (!last) return;
  pendingChat = last.subject;
  const space = await ensureSpace();
  await browser.spaces.open(space.id);
  // If the desk tab was already open it will not reload: tell it directly.
  browser.runtime.sendMessage({ type: "open-chat", subject: last.subject }).catch(() => {});
});

browser.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "take-pending-chat") {
    const subject = pendingChat;
    pendingChat = null;
    return Promise.resolve(subject);
  }
});

browser.messages.onNewMailReceived.addListener((folder, list) => {
  // No listener open (desk tab closed) is normal: swallow that error.
  browser.runtime.sendMessage({ type: "new-mail", folderId: folder.id, count: list.messages.length }).catch(() => {});
});

// Run once per background start even though several events call it (avoids a
// create/create race that would throw "already exists").
let started = null;
function init() {
  started ??= Promise.all([
    ensureSpace().catch((e) => console.error("[mail-desk] space", e)),
    ensureTags().catch((e) => console.error("[mail-desk] tags", e)),
    ensureMenu().catch((e) => console.error("[mail-desk] menu", e)),
  ]);
  return started;
}

// MV3 background is an event page: these listeners make it start with Thunderbird.
browser.runtime.onStartup.addListener(init);
browser.runtime.onInstalled.addListener(init);
init();
