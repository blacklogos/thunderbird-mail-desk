// Storage for thread-meta (snooze, private notes). Local to this Thunderbird profile.

import { applyMeta } from "../lib/thread-meta.js";

const META_KEY = "desk-thread-meta";

const load = async () => (await browser.storage.local.get(META_KEY))[META_KEY] || {};

async function patch(key, fn) {
  const meta = await load();
  const next = fn({ ...(meta[key] || {}) });
  if (!next.snoozeUntil) delete next.snoozeUntil;
  if (!next.notes?.length) delete next.notes;
  if (!next.events?.length) delete next.events;
  if (Object.keys(next).length) meta[key] = next;
  else delete meta[key];
  await browser.storage.local.set({ [META_KEY]: meta });
  return next;
}

// Applies meta to the threads. Threads whose snooze ran out come back as Open:
// setStatus is passed in so the status tag logic stays in desk-data.js.
export async function attachMeta(threads, setStatus) {
  const woke = applyMeta(threads, await load());
  for (const t of threads.filter((x) => woke.includes(x.key))) {
    if (t.status !== "open") {
      await setStatus(t, "open");
      t.status = "open";
    }
    await patch(t.key, (m) => ({ ...m, snoozeUntil: 0 }));
  }
  return woke.length;
}

export const snooze = (key, until) => patch(key, (m) => ({ ...m, snoozeUntil: until }));

export async function addNote(key, text) {
  const m = await patch(key, (x) => ({ ...x, notes: [...(x.notes || []), { at: Date.now(), text }] }));
  return m.notes;
}

// System lines in the timeline ("Chuyển sang Waiting", "Hoãn tới ..."). Keeps the last 50.
export async function addEvent(key, text) {
  const m = await patch(key, (x) => ({ ...x, events: [...(x.events || []), { at: Date.now(), text }].slice(-50) }));
  return m.events;
}

const SNIPPETS_KEY = "desk-snippets";
export const loadSnippets = async () => (await browser.storage.local.get(SNIPPETS_KEY))[SNIPPETS_KEY] || [];
export async function saveSnippet(snippet) {
  const list = [...(await loadSnippets()).filter((s) => s.name !== snippet.name || s.channelId !== snippet.channelId), snippet];
  await browser.storage.local.set({ [SNIPPETS_KEY]: list });
  return list;
}
