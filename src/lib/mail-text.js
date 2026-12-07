// Pure helpers for turning raw email into chat-sized text. No browser APIs here,
// so `bun test` can cover them directly.

const SUBJECT_PREFIX = /^\s*((re|fw|fwd|tl|tr|aw|sv|vs|trả lời|chuyển tiếp)\s*(\[\d+\])?\s*:\s*)+/i;

export function normalizeSubject(subject = "") {
  let s = String(subject).trim();
  let prev;
  do {
    prev = s;
    s = s.replace(SUBJECT_PREFIX, "").trim();
  } while (s !== prev);
  return s || "(no subject)";
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

export function htmlToText(html = "") {
  return String(html)
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
    // Gmail and Outlook wrap the quoted history in these blocks: drop them whole.
    .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, "")
    .replace(/<div class="gmail_quote[\s\S]*$/i, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => {
      if (e[0] === "#") {
        const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Lines that start the quoted history in common clients (EN + VN).
const QUOTE_HEADERS = [
  /^On .{4,200}wrote:\s*$/i,
  /^Vào .{4,200}đã viết:\s*$/i,
  /^-{2,}\s*Original Message\s*-{2,}/i,
  /^-{2,}\s*Forwarded message\s*-{2,}/i,
  /^From: .+$/i,
  /^Từ: .+$/i,
];

export function stripQuoted(text = "") {
  const out = [];
  const lines = String(text).replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (QUOTE_HEADERS.some((re) => re.test(line.trim()))) break;
    // "On Mon, ... <x@y>" often wraps onto a second line ending in "wrote:".
    if (/^On .+/i.test(line.trim()) && /wrote:\s*$/i.test((lines[i + 1] || "").trim())) break;
    if (/^-- ?$/.test(line)) break; // signature delimiter
    if (/^\s*>/.test(line)) continue;
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// Walk a messages.getFull() MessagePart tree, prefer text/plain, fall back to html.
export function extractBody(part) {
  let plain = null;
  let html = null;
  const walk = (p) => {
    if (!p) return;
    const type = (p.contentType || "").toLowerCase();
    const isAttachment = p.name && !type.startsWith("text/");
    if (!isAttachment && typeof p.body === "string") {
      if (type.startsWith("text/plain") && plain == null) plain = p.body;
      else if (type.startsWith("text/html") && html == null) html = p.body;
    }
    (p.parts || []).forEach(walk);
  };
  walk(part);
  const raw = plain != null ? plain : htmlToText(html || "");
  return stripQuoted(raw);
}

// "Tri Vo <tri@mtri.me>" -> { name: "Tri Vo", email: "tri@mtri.me" }
export function parseAddress(value = "") {
  const m = String(value).match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || m[2].trim(), email: m[2].trim().toLowerCase() };
  const email = String(value).trim().toLowerCase();
  return { name: email, email };
}

// Fallback for messages.listInlineTextParts() parts: [{ contentType, content }].
// Used when getFull fails (large IMAP mail whose attachments were never downloaded).
export function bodyFromTextParts(parts = []) {
  const plain = parts.find((p) => /^text\/plain/i.test(p.contentType || ""));
  const html = parts.find((p) => /^text\/html/i.test(p.contentType || ""));
  return stripQuoted(plain ? plain.content : htmlToText(html?.content || ""));
}
