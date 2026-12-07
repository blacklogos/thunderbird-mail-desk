// Shared page state for the desk modules. Only Thunderbird tags and storage.local persist.

// "Gọn" toggle is a per-viewer preference: localStorage is enough.
const readCompact = () => { try { return localStorage.getItem("desk-compact") !== "0"; } catch { return true; } };

export const state = {
  config: null, compact: readCompact(), identities: new Map(), myEmails: new Set(),
  channels: [], channel: null, threads: [], pool: [], thread: null, bubbles: [],
  selected: new Set(), anchor: null, view: "chat", filter: "all", openCounts: new Map(),
};

export const $ = (sel) => document.querySelector(sel);

// Power User (Settings): smart views, snooze, notes, canned replies, contact panel.
export const isPower = () => Boolean(state.config?.powerUser);

// Errors stay visible here instead of being overwritten by the next render.
export function showError(where, e) {
  console.error("[mail-desk]", where, e);
  const box = $("#error");
  box.hidden = false;
  box.textContent = `${where}: ${e?.message || e}`;
}
