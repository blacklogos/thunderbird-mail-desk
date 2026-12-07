// Right column: who the open thread is with, their other threads, and a
// "Tạo GitHub issue" button that opens a prefilled issue page (Tri submits it).

import { compactForChat } from "../lib/chat-compact.js";
import { REPO_RE, issueUrl, otherThreads } from "../lib/contact.js";
import { initials } from "../lib/timeline-items.js";
import { groupThreads } from "../lib/thread-model.js";
import { queryAll, sinceDate } from "./desk-data.js";
import { el } from "./desk-view.js";

const $ = (sel) => document.querySelector(sel);
const shortAge = (ms) => new Date(ms).toLocaleDateString("vi-VN", { day: "numeric", month: "numeric" });

// ctx: { config(), saveConfig(cfg), myEmails(), openThread(key) -> bool, bubbles(), onError(where, e) }
export function initContactPanel(ctx) {
  let current = null;
  const panel = $("#contact");
  const repoInput = $("#issue-repo");
  const channelOf = (t) => ctx.config().channels.find((c) => c.id === t?.channelId);

  async function fileIssue() {
    const t = current;
    const repo = repoInput.value.trim();
    if (!t) return;
    if (!REPO_RE.test(repo)) {
      repoInput.setCustomValidity("Repo cần dạng chủ/tên, ví dụ blacklogos/bearly");
      return repoInput.reportValidity();
    }
    repoInput.setCustomValidity("");
    const ch = channelOf(t);
    if (ch && ch.githubRepo !== repo) {
      await ctx.saveConfig({ ...ctx.config(), channels: ctx.config().channels.map((c) => (c === ch ? { ...c, githubRepo: repo } : c)) });
    }
    // Quote the last mail from them; a body that could not be read is left out.
    const last = [...ctx.bubbles()].reverse().find((b) => !b.mine) || ctx.bubbles().at(-1);
    const excerpt = last && !last.unread ? compactForChat(last.text) : "";
    const url = issueUrl(repo, { subject: t.subject, senderName: t.counterpart?.name, date: last?.date || t.lastDate, excerpt });
    await browser.windows.openDefaultBrowser(url);
  }

  async function loadOthers(t) {
    const list = $("#contact-threads");
    const email = t.counterpart?.email;
    list.replaceChildren(el("li", { class: "empty" }, "Đang tìm…"));
    const mail = email ? await queryAll({ author: email, fromDate: sinceDate() }, 500) : [];
    if (current !== t) return;
    const others = otherThreads(groupThreads(mail, ctx.myEmails()), t.key);
    list.replaceChildren(...(others.length ? others.map((o) => el("li", {}, el("button", {
      onclick: () => ctx.openThread(o.key) || browser.messageDisplay.open({ messageId: o.messages.at(-1).id, location: "tab" }),
    }, el("span", { class: "subj" }, o.subject), el("span", { class: "measured" }, `${o.messages.length} mail, ${shortAge(o.lastDate)}`))))
      : [el("li", { class: "empty" }, "Không có thread nào khác trong 90 ngày")]));
  }

  $("#file-issue").addEventListener("click", () => fileIssue().catch((e) => ctx.onError("GitHub issue", e)));
  repoInput.addEventListener("input", () => repoInput.setCustomValidity(""));

  return {
    show(t) {
      current = t;
      panel.hidden = !t;
      if (!t) return;
      const who = t.counterpart || {};
      $("#contact-avatar").textContent = initials(who.name || who.email);
      $("#contact-name").textContent = who.name || who.email || "(không rõ)";
      $("#contact-email").textContent = who.email || "";
      repoInput.value = channelOf(t)?.githubRepo || repoInput.value;
      loadOthers(t).catch((e) => ctx.onError("Thread khác", e));
    },
  };
}
