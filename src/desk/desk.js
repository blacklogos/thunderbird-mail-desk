// Wires data + view for the desk page. Power User features live in power.js.

import { compactForChat } from "../lib/chat-compact.js";
import { nextSelection } from "../lib/selection.js";
import { timeline } from "../lib/thread-meta.js";
import { CHATS_CHANNEL, convertToChat, loadBubbles, loadIdentities, resetCaches, setStatus } from "./desk-data.js";
import { loadConfig, saveConfig } from "./channel-data.js";
import { loadList, setList } from "./desk-lists.js";
import { $, isPower, showError, state } from "./desk-state.js";
import { initPower, logEvent, refilterSmart, showContact, smartRail } from "./power.js";
import { bindSeg, channelLabel, renderBulkBar, renderBubbles, renderChannels, renderConversationHeader, renderLoading, renderThreads } from "./desk-view.js";

const STATUS_NAME = { open: "Open", waiting: "Waiting", done: "Done" };

// Resolves once the channel list is loaded. A menu click can send "open-chat"
// while the page is still starting; it must wait for this or it renders an
// empty channel list.
let channelsLoaded;
const channelsReady = new Promise((r) => { channelsLoaded = r; });

function drawRail() {
  const active = state.channel?.id;
  renderChannels(smartRail(), active, state.openCounts, pickChannel, "#smart-list");
  renderChannels(state.channels, active, state.openCounts, pickChannel);
}

// Newsletters (List-* headers) stay out of channels unless "Newsletter" is on.
// Snoozed threads leave every list except the "Đang hoãn" smart view.
// Smart views have already filtered their list (applyView).
const unhidden = () => (state.channel?.view ? state.threads : state.threads.filter((t) => !t.snoozed && (state.config?.showBulk || !t.bulk)));
const openCount = () => unhidden().filter((t) => t.status === "open").length;

function visibleThreads() {
  const shown = unhidden();
  if (state.view === "board" || state.filter === "all") return shown;
  return shown.filter((t) => t.status === state.filter);
}

function drawBulkToggle() {
  const n = state.threads.filter((t) => t.bulk).length;
  const b = $("#show-bulk");
  b.hidden = !n || state.channel?.id === CHATS_CHANNEL.id;
  b.textContent = `Newsletter ${n}`;
  b.classList.toggle("on", Boolean(state.config?.showBulk));
}

// After any status or list change: counts, rail, toggle, list.
function redraw() {
  if (state.channel.view) refilterSmart();
  else state.openCounts.set(state.channel.id, openCount());
  drawRail();
  drawBulkToggle();
  drawThreads();
}

async function toggleBulk() {
  state.config = await saveConfig({ ...state.config, showBulk: !state.config.showBulk });
  redraw();
}

function drawThreads() {
  renderThreads(visibleThreads(), state.view, { activeKey: state.thread?.key, selected: state.selected, onClick: clickThread, onMove: moveThreads });
  renderBulkBar(state.selected.size, (st) => moveThreads([...state.selected], st), clearSelection);
}

// Plain click opens the thread; Shift/⌘ clicks only change the selection.
function clickThread(t, e, listKeys) {
  const mods = { shift: e.shiftKey, toggle: e.metaKey || e.ctrlKey };
  ({ selected: state.selected, anchor: state.anchor } = nextSelection(state.selected, state.anchor, listKeys, t.key, mods));
  if (mods.shift || mods.toggle) drawThreads();
  else pickThread(t);
}

function clearSelection() {
  state.selected = new Set(state.thread ? [state.thread.key] : []);
  drawThreads();
}

function closeThread() {
  state.thread = null;
  renderConversationHeader(null);
  showContact(null);
  $("#bubbles").replaceChildren();
}

async function pickChannel(channel) {
  state.channel = channel;
  state.selected = new Set();
  state.anchor = null;
  $("#channel-title").textContent = channelLabel(channel);
  closeThread();
  drawRail();
  renderLoading("#thread-list");
  $("#show-bulk").hidden = true;
  const list = await loadList(channel).catch((e) => { showError(channel.name, e); return { threads: [], pool: channel.view ? [] : undefined, verify: async () => 0 }; });
  if (state.channel !== channel) return;
  setList(list);
  redraw();
  const changed = await list.verify().catch((e) => { showError("Lọc newsletter", e); return 0; });
  if (changed && state.channel === channel) redraw();
}

// New mail refreshes the list but keeps the open conversation; it reloads only
// when that thread itself got a new message. Events come in bursts while
// Thunderbird syncs, so wait for a quiet moment first.
let newMailTimer;
function onNewMail() {
  clearTimeout(newMailTimer);
  newMailTimer = setTimeout(() => refreshChannel().catch((e) => showError("Mail mới", e)), 3000);
}

async function refreshChannel() {
  const channel = state.channel;
  const open = state.thread;
  if (!channel) return;
  resetCaches();
  const list = await loadList(channel);
  if (state.channel !== channel) return;
  setList(list);
  redraw();
  const same = open && (list.pool || list.threads).find((t) => t.key === open.key);
  if (!same || state.thread !== open) return;
  if (same.messages.length !== open.messages.length) await pickThread(same);
  else state.thread = same;
}

async function pickThread(thread) {
  state.thread = thread;
  state.bubbles = [];
  drawThreads();
  renderConversationHeader(thread);
  showContact(thread);
  renderLoading("#bubbles");
  const bubbles = await loadBubbles(thread, state.myEmails);
  if (state.thread !== thread) return;
  state.bubbles = bubbles;
  drawBubbles();
}

function drawBubbles() {
  const t = state.thread;
  const mail = state.compact ? state.bubbles.map((b) => ({ ...b, text: compactForChat(b.text) })) : state.bubbles;
  const items = isPower() ? timeline(mail, t?.notes, t?.events) : timeline(mail);
  renderBubbles(items, (id) => browser.messageDisplay.open({ messageId: id, location: "tab" }));
}

function toggleCompact() {
  state.compact = !state.compact;
  try { localStorage.setItem("desk-compact", state.compact ? "1" : "0"); } catch {}
  $("#compact").classList.toggle("on", state.compact);
  drawBubbles();
}

async function applyStatus(t, status) {
  await setStatus(t, status);
  t.status = status;
  t.events = await logEvent(t, `Chuyển sang ${STATUS_NAME[status]}`);
}

// Drop on a column or a bulk-bar button: change status for every key, render once.
async function moveThreads(keys, status) {
  for (const t of state.threads.filter((x) => keys.includes(x.key) && x.status !== status)) await applyStatus(t, status);
  if (state.thread && keys.includes(state.thread.key)) {
    renderConversationHeader(state.thread);
    drawBubbles();
  }
  redraw();
}

const changeStatus = (status) => state.thread && state.thread.status !== status && moveThreads([state.thread.key], status);

// Turn the open thread into a chat, then jump to it in the Chats channel.
async function toChat() {
  if (!state.thread) return;
  await convertToChat(state.thread.messages[0]);
  await openChat(state.thread.subject);
}

async function openChat(subject) {
  await channelsReady;
  await pickChannel(CHATS_CHANNEL);
  const key = subject.toLowerCase();
  const t = state.threads.find((x) => x.key === key || x.subject.toLowerCase() === key);
  if (t) await pickThread(t);
}

async function init() {
  // No channels yet (first run on this machine): the setup wizard comes first.
  state.config = await loadConfig();
  if (!state.config?.channels.length) return location.replace("../setup/setup.html");
  $("#settings").addEventListener("click", () => location.assign("../setup/setup.html#settings"));
  $("#show-bulk").addEventListener("click", toggleBulk);
  bindSeg(".bar .seg[role=tablist]", (b) => { state.view = b.dataset.view; drawThreads(); });
  bindSeg("#filters", (b) => { state.filter = b.dataset.filter; drawThreads(); });
  for (const b of document.querySelectorAll("#status-buttons button")) b.addEventListener("click", () => changeStatus(b.dataset.status));
  initPower({ pickThread, drawBubbles, closeThread: () => { closeThread(); drawRail(); drawThreads(); } });
  $("#to-chat").addEventListener("click", toChat);
  $("#compact").addEventListener("click", toggleCompact);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && state.selected.size > 1) clearSelection(); });
  $("#compact").classList.toggle("on", state.compact);
  $("#refresh").addEventListener("click", () => { resetCaches(); if (state.channel) pickChannel(state.channel); });
  browser.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "new-mail") onNewMail();
    if (msg?.type === "open-chat") openChat(msg.subject).catch((e) => showError("Mở chat", e));
  });

  state.identities = await loadIdentities().catch((e) => { showError("Đọc tài khoản", e); return new Map(); });
  state.myEmails = new Set(state.identities.keys());
  state.channels = [CHATS_CHANNEL, ...state.config.channels];
  drawRail();
  channelsLoaded();
  // Opened from the "Chuyển thành chat" menu? Jump straight to that chat.
  const pending = await browser.runtime.sendMessage({ type: "take-pending-chat" }).catch(() => null);
  if (pending) await openChat(pending);
  else await pickChannel(state.channels[1] || CHATS_CHANNEL);
}

init().catch((e) => showError("Khởi động", e));
