// Power User features, on only when Settings has "Chế độ Power User" ticked:
// smart views, snooze, private notes, status events, canned replies, contact panel.
// With it off none of this loads, and snoozed threads simply show in their channel.

import { SMART_VIEWS, applyView, mergeThreads } from "../lib/smart-views.js";
import { snoozeUntil } from "../lib/thread-meta.js";
import { loadChannelThreads, markBulk, saveConfig, verifyBulk } from "./channel-data.js";
import { setStatus } from "./desk-data.js";
import { initComposer } from "./composer.js";
import { initContactPanel } from "./contact-panel.js";
import { $, isPower, showError, state } from "./desk-state.js";
import { addEvent, attachMeta, snooze } from "./meta-data.js";

export const SMART = SMART_VIEWS.map((v) => ({ id: v.id, name: v.name, hint: v.hint, virtual: true, view: v }));
export const smartRail = () => (isPower() ? SMART : []);

let contact = { show() {} };
export const showContact = (t) => contact.show(isPower() ? t : null);

// Counts computed from an older pool would lie after a snooze or a wake-up.
export const dropSmartCounts = () => SMART.forEach((s) => state.openCounts.delete(s.id));

// Smart views re-filter the merged pool, so a thread moved to Done leaves "Chờ trả lời".
export function refilterSmart() {
  if (!state.channel?.view) return;
  for (const s of SMART) state.openCounts.set(s.id, applyView(s.view, state.pool).length);
  state.threads = applyView(state.channel.view, state.pool);
}

// Notes, events and snooze from storage; snoozes that ran out reopen their thread.
export async function applyThreadMeta(threads) {
  if (!isPower()) return;
  const woke = await attachMeta(threads, setStatus).catch((e) => showError("Hoãn và ghi chú", e));
  if (woke) dropSmartCounts();
}

// A failed log line must not undo the status change the user just made.
export async function logEvent(t, text) {
  if (!isPower()) return t.events;
  return addEvent(t.key, text).catch((e) => { showError("Ghi sự kiện", e); return t.events; });
}

// A smart view merges every configured channel (Chats excluded: those are tagged
// conversations, already followed there) and hides newsletters. Returns the
// header checks still to run, so the caller can redraw after them.
export async function loadSmartPool() {
  const lists = await Promise.all(state.config.channels.map(async (c) => {
    const ts = await loadChannelThreads(c, state.myEmails).catch((e) => { showError(c.name, e); return []; });
    for (const t of ts) t.channelId = c.id;
    return { ts, ...(await markBulk(ts, state.myEmails)) };
  }));
  const pool = mergeThreads(lists.map((l) => l.ts));
  await applyThreadMeta(pool);
  return { pool, verify: () => verifyBulk(lists.flatMap((l) => l.verify)).catch(() => 0) };
}

// Snoozing hides the thread from its lists; it comes back as Open on the date.
async function changeSnooze(choice, afterChange) {
  const t = state.thread;
  if (!t || !choice) return;
  t.snoozed = choice === "clear" ? 0 : snoozeUntil(choice);
  t.woke = false;
  await snooze(t.key, t.snoozed);
  t.events = await logEvent(t, t.snoozed ? `Hoãn tới ${new Date(t.snoozed).toLocaleString("vi-VN")}` : "Bỏ hoãn");
  if (state.channel.view) refilterSmart();
  else dropSmartCounts();
  afterChange();
}

// ui: { pickThread(t), drawBubbles(), closeThread() }
export function initPower(ui) {
  document.body.classList.toggle("power", isPower());
  initComposer({ thread: () => state.thread, identities: () => state.identities, power: isPower, onNotes: ui.drawBubbles, onError: showError });
  if (!isPower()) return;
  contact = initContactPanel({
    config: () => state.config,
    saveConfig: async (cfg) => { state.config = await saveConfig(cfg); },
    myEmails: () => state.myEmails,
    bubbles: () => state.bubbles,
    openThread: (key) => { const t = state.threads.find((x) => x.key === key); if (t) ui.pickThread(t); return Boolean(t); },
    onError: showError,
  });
  $("#snooze").addEventListener("change", (e) => changeSnooze(e.target.value, ui.closeThread).catch((x) => showError("Hoãn", x)));
}
