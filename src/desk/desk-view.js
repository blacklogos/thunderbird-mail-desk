// DOM rendering only. Email content is untrusted: always textContent, never innerHTML.

import { ageLabel } from "../lib/thread-model.js";
import { dragKeys } from "../lib/selection.js";
import { SNOOZE_CHOICES } from "../lib/thread-meta.js";
import { initials, withDayDividers } from "../lib/timeline-items.js";

const $ = (sel) => document.querySelector(sel);

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c instanceof Node ? c : document.createTextNode(String(c ?? "")));
  return node;
}

const STATUS_LABEL = { open: "Open", waiting: "Waiting", done: "Done" };

export const channelLabel = (c) => (c.virtual ? c.name : `# ${c.name}`);

export function renderChannels(channels, activeId, openCounts, onPick, target = "#channel-list") {
  const list = $(target);
  list.replaceChildren(...channels.map((c) => {
    const n = openCounts.get(c.id);
    return el("li", {}, el("button", { class: c.id === activeId ? "on" : "", onclick: () => onPick(c), ...(c.hint ? { title: c.hint } : {}) },
      el("span", {}, channelLabel(c)), n ? el("span", { class: "count" }, n) : ""));
  }));
}

// ui: { activeKey, selected:Set, onClick(thread, event, listKeys), onMove(keys, status) }
function threadItem(t, ui, listKeys, draggable) {
  const who = t.counterpart?.name || "(không rõ)";
  const sla = t.status === "open" && t.lastInbound ? `chờ ${ageLabel(new Date(t.lastInbound.date).getTime())}` : "";
  const sel = ui.selected.size > 1 && ui.selected.has(t.key);
  const li = el("li", draggable ? { draggable: "true" } : {}, el("button", {
    class: `thread${t.key === ui.activeKey ? " on" : ""}${sel ? " sel" : ""}${t.unread ? " unread" : ""}`,
    onclick: (e) => ui.onClick(t, e, listKeys),
  },
  el("div", { class: "row" }, el("span", { class: "who" }, who), el("span", { class: `pill ${t.status}` }, STATUS_LABEL[t.status])),
  el("div", { class: "subj" }, t.subject),
  el("div", { class: "meta" },
    el("span", { class: "measured" }, `${t.messages.length} mail`),
    el("span", { class: "measured" }, ageLabel(t.lastDate)),
    sla ? el("span", { class: "measured wait" }, sla) : "",
    t.woke ? el("span", { class: "woke" }, "nhắc lại") : "",
    t.snoozed ? el("span", { class: "measured" }, `hoãn tới ${shortDate(t.snoozed)}`) : "")));
  if (draggable) {
    li.addEventListener("dragstart", (e) => {
      const keys = dragKeys(ui.selected, t.key);
      e.dataTransfer.setData("text/x-desk-threads", JSON.stringify(keys));
      if (keys.length > 1) e.dataTransfer.setDragImage(dragBadge(keys.length), 16, 16);
    });
  }
  return li;
}

// Small "N thread" badge shown under the cursor while dragging a selection.
function dragBadge(n) {
  let b = document.getElementById("drag-badge");
  if (!b) {
    b = el("div", { id: "drag-badge" });
    document.body.append(b);
  }
  b.textContent = `${n} thread`;
  return b;
}

// Board columns accept dropped cards. Bound once; the handler is swapped per render.
let moveHandler = () => {};
let dropBound = false;
function bindDrop() {
  if (dropBound) return;
  dropBound = true;
  for (const col of document.querySelectorAll("#board .col")) {
    col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("drop"); });
    col.addEventListener("dragleave", () => col.classList.remove("drop"));
    col.addEventListener("drop", (e) => {
      e.preventDefault();
      col.classList.remove("drop");
      const raw = e.dataTransfer.getData("text/x-desk-threads");
      if (raw) moveHandler(JSON.parse(raw), col.dataset.status);
    });
  }
}

export function renderBulkBar(count, onStatus, onClear) {
  const bar = $("#bulk-bar");
  bar.hidden = count < 2;
  if (count < 2) return;
  bar.replaceChildren(
    el("span", { class: "n" }, `${count} đã chọn`),
    ...["open", "waiting", "done"].map((st) => el("button", { class: st, onclick: () => onStatus(st), title: `Chuyển sang ${STATUS_LABEL[st]}` }, STATUS_LABEL[st])),
    el("span", { class: "sep" }),
    el("button", { class: "x", onclick: onClear, title: "Bỏ chọn (Esc)" }, "Bỏ chọn"));
}

export function renderThreads(threads, view, ui) {
  const chat = view === "chat";
  moveHandler = ui.onMove;
  document.body.classList.toggle("board-view", !chat);
  $("#thread-list").hidden = !chat;
  $("#filters").hidden = !chat;
  $("#board").hidden = chat;
  if (chat) {
    const keys = threads.map((t) => t.key);
    $("#thread-list").replaceChildren(...(threads.length
      ? threads.map((t) => threadItem(t, ui, keys, false))
      : [el("li", { class: "empty" }, "Chưa có thread nào ở đây.")]));
    return;
  }
  bindDrop();
  for (const col of document.querySelectorAll("#board .col")) {
    const items = threads.filter((t) => t.status === col.dataset.status);
    const keys = items.map((t) => t.key);
    col.querySelector("ul").replaceChildren(...items.map((t) => threadItem(t, ui, keys, true)));
    col.querySelector(".n").textContent = items.length;
  }
}

const shortDate = (ms) => new Date(ms).toLocaleString("vi-VN", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

function renderSnooze(thread) {
  const box = $("#snooze");
  box.hidden = !thread;
  box.replaceChildren(
    el("option", { value: "" }, thread?.snoozed ? `Hoãn tới ${shortDate(thread.snoozed)}` : "Hoãn…"),
    ...SNOOZE_CHOICES.map((c) => el("option", { value: c.id }, c.label)),
    ...(thread?.snoozed ? [el("option", { value: "clear" }, "Bỏ hoãn")] : []));
  box.value = "";
}

export function renderConversationHeader(thread) {
  renderSnooze(thread);
  $("#conv-subject").textContent = thread ? thread.subject : "Chưa chọn thread";
  $("#conv-meta").replaceChildren(...(thread ? [el("span", {}, thread.counterpart?.email || ""), el("span", { class: "measured" }, `${thread.messages.length} mail`)] : []));
  $("#status-buttons").hidden = !thread;
  $("#composer").hidden = !thread;
  $("#to-chat").hidden = !thread || thread.isChat;
  $("#compact").hidden = !thread;
  for (const b of document.querySelectorAll("#status-buttons button")) {
    b.classList.toggle("on", !!thread && b.dataset.status === thread.status);
  }
}

// items: mail bubbles [{ id, mine, author, from, to, cc, date, text }], notes
// [{ note, date, text }] and events [{ event, date, text }], sorted by date.
const clock = (d) => new Date(d).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

const noteItem = (n) => el("li", { class: "note" },
  el("div", { class: "head" }, el("span", {}, "Ghi chú riêng"), el("time", { class: "measured" }, clock(n.date))),
  el("div", {}, n.text));

const eventItem = (e) => el("li", { class: "event" }, el("span", {}, e.text), el("time", { class: "measured" }, clock(e.date)));

function details(b) {
  const row = (label, list) => (list.length ? [el("dt", {}, label), el("dd", {}, list.join(", "))] : []);
  return el("dl", { class: "details", hidden: "" }, ...row("Từ", [b.from]), ...row("Đến", b.to), ...row("Cc", b.cc),
    el("dt", {}, "Lúc"), el("dd", {}, new Date(b.date).toLocaleString("vi-VN")));
}

function mailItem(b, onOpenMail) {
  const more = details(b);
  const toggle = el("button", { class: "linkish", "aria-expanded": "false", onclick: () => {
    more.hidden = !more.hidden;
    toggle.setAttribute("aria-expanded", String(!more.hidden));
    toggle.textContent = more.hidden ? "Chi tiết" : "Ẩn chi tiết";
  } }, "Chi tiết");
  return el("li", { class: `bubble ${b.mine ? "mine" : "theirs"}` },
    el("div", { class: "head" },
      el("span", { class: "avatar", "aria-hidden": "true" }, initials(b.author)),
      el("span", { class: "author" }, b.author),
      el("time", { class: "measured" }, clock(b.date))),
    more,
    el("div", {}, b.text || "(không có nội dung văn bản)"),
    el("div", { class: "foot" }, toggle, el("button", { class: "linkish", onclick: () => onOpenMail(b.id) }, "Mở mail gốc")));
}

export function renderBubbles(items, onOpenMail) {
  const box = $("#bubbles");
  box.replaceChildren(...withDayDividers(items).map((it) => {
    if (it.day) return el("li", { class: "day" }, el("span", {}, it.day));
    if (it.note) return noteItem(it);
    if (it.event) return eventItem(it);
    return mailItem(it, onOpenMail);
  }));
  box.scrollTop = box.scrollHeight;
}

// Segmented control: one "on" button at a time.
export function bindSeg(selector, onPick) {
  const buttons = [...document.querySelectorAll(`${selector} button`)];
  for (const b of buttons) {
    b.addEventListener("click", () => {
      buttons.forEach((x) => x.classList.toggle("on", x === b));
      onPick(b);
    });
  }
}

export function renderLoading(target, text = "Đang tải...") {
  $(target).replaceChildren(el("li", { class: "empty" }, text));
}
