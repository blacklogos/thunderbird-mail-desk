// Contact panel helpers. Pure.

export const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

// threads from groupThreads over the sender's mail; the open one is left out.
export const otherThreads = (threads, openKey, limit = 8) =>
  threads.filter((t) => t.key !== openKey).sort((a, b) => b.lastDate - a.lastDate).slice(0, limit);

// Prefilled "new issue" page. Nothing is filed: Tri reviews and submits on GitHub.
// The sender's email address stays out of the body (repos can be public).
export function issueUrl(repo, { subject, senderName, date, excerpt }) {
  if (!REPO_RE.test(repo || "")) throw new Error("Repo cần dạng chủ/tên, ví dụ blacklogos/bearly");
  const quoted = (excerpt || "").trim().slice(0, 1500).split("\n").map((l) => `> ${l}`).join("\n");
  const body = [`Từ mail của ${senderName || "khách"}, ${new Date(date).toLocaleDateString("vi-VN")}.`, "", quoted].join("\n");
  return `https://github.com/${repo}/issues/new?${new URLSearchParams({ title: subject, body })}`;
}
