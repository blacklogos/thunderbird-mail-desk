// The composer under a conversation: "Trả lời" opens Thunderbird's compose window
// (never sends), "Ghi chú" saves a private note. "/" at the start lists canned replies.

import { fillSnippet, matchSnippets, newSnippet, snippetPreview, snippetQuery } from "../lib/snippets.js";
import { openReply } from "./desk-data.js";
import { addNote, loadSnippets, saveSnippet } from "./meta-data.js";
import { el } from "./desk-view.js";

const $ = (sel) => document.querySelector(sel);
const PLACEHOLDER = {
  reply: "Viết trả lời… (⌘↵ mở cửa sổ soạn thư, bạn tự bấm Send)",
  replyPower: "Viết trả lời… Gõ / để chèn câu trả lời mẫu, ⌘↵ mở cửa sổ soạn thư, bạn tự bấm Send",
  note: "Ghi chú riêng, chỉ lưu trên máy này, không gửi cho ai",
};

// ctx: { thread(), identities(), power(), onNotes(thread), onError(where, e) }
// With Power User off it is a plain reply box: no notes tab, no "/" menu.
export function initComposer(ctx) {
  let mode = "reply";
  let snippets = [];
  let matches = [];
  let active = 0;
  const box = $("#reply-text");
  const menu = $("#snippet-menu");
  if (ctx.power()) loadSnippets().then((s) => { snippets = s; }).catch((e) => ctx.onError("Đọc câu trả lời mẫu", e));

  function setMode(next) {
    mode = next;
    document.querySelectorAll("#composer-mode button").forEach((b) => b.classList.toggle("on", b.dataset.mode === mode));
    $("#composer").classList.toggle("note-mode", mode === "note");
    $("#reply-btn").textContent = mode === "note" ? "Lưu ghi chú" : "Soạn trả lời";
    box.placeholder = PLACEHOLDER[mode === "reply" && ctx.power() ? "replyPower" : mode];
    syncExtras();
  }

  function syncExtras() {
    const q = mode === "reply" && ctx.power() ? snippetQuery(box.value) : null;
    matches = q === null ? [] : matchSnippets(snippets, q, ctx.thread()?.channelId);
    active = Math.min(active, Math.max(0, matches.length - 1));
    menu.hidden = q === null;
    menu.replaceChildren(...(matches.length
      ? matches.map((s, i) => el("li", { role: "option", "aria-selected": String(i === active) },
        el("button", { type: "button", onclick: () => insert(s) }, el("strong", {}, s.name), el("span", {}, snippetPreview(s)))))
      : [el("li", { class: "empty" }, snippets.length ? "Không có mẫu khớp" : "Chưa có mẫu. Viết một câu trả lời rồi bấm Lưu làm mẫu")]));
    $("#save-snippet").hidden = !ctx.power() || mode !== "reply" || !box.value.trim() || box.value.startsWith("/");
  }

  function insert(s) {
    box.value = fillSnippet(s.text, { name: ctx.thread()?.counterpart?.name });
    box.focus();
    syncExtras();
  }

  async function submit() {
    const t = ctx.thread();
    if (!t) return;
    if (mode === "note") {
      if (!box.value.trim()) return;
      t.notes = await addNote(t.key, box.value.trim());
      ctx.onNotes(t);
    } else await openReply(t, box.value, ctx.identities());
    box.value = "";
    syncExtras();
  }

  async function saveAsSnippet() {
    snippets = await saveSnippet(newSnippet(box.value, ctx.thread()?.channelId));
    $("#save-snippet").textContent = "Đã lưu";
    setTimeout(() => { $("#save-snippet").textContent = "Lưu làm mẫu"; }, 1500);
  }

  const run = (where, fn) => () => fn().catch((e) => ctx.onError(where, e));
  for (const b of document.querySelectorAll("#composer-mode button")) b.addEventListener("click", () => setMode(b.dataset.mode));
  $("#reply-btn").addEventListener("click", run("Soạn", submit));
  $("#save-snippet").addEventListener("click", run("Lưu mẫu", saveAsSnippet));
  box.addEventListener("input", syncExtras);
  box.addEventListener("keydown", (e) => {
    if (!menu.hidden && matches.length && ["ArrowDown", "ArrowUp", "Enter", "Tab"].includes(e.key) && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      if (e.key === "ArrowDown") active = (active + 1) % matches.length;
      else if (e.key === "ArrowUp") active = (active - 1 + matches.length) % matches.length;
      else return insert(matches[active]);
      return syncExtras();
    }
    if (e.key === "Escape" && !menu.hidden) { box.value = ""; syncExtras(); }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run("Soạn", submit)();
  });
  setMode("reply");
  return { reset: () => { box.value = ""; syncExtras(); } };
}
