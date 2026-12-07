// "Gọn" mode: make an email body read like a chat message. Pure, tested in bun.
// Drops the greeting line, the sign-off block and mobile footers, and re-joins
// lines that the sender's client hard-wrapped at ~72 characters.

const GREETING = /^(hi|hello|hey|dear|chào|xin chào|kính gửi|gửi|thân gửi|dạ chào)\b.{0,50}$/i;
const CLOSING = /^(thanks|thank you|many thanks|best|regards|kind regards|best regards|cheers|sincerely|cảm ơn|cám ơn|em cảm ơn|em cám ơn|xin cảm ơn|trân trọng|thân|thân mến|thân ái|chúc .{0,30} vui)\b/i;
const FOOTER = /^(sent from my|gửi từ|get outlook for|envoyé de mon)/i;
const LIST_START = /^\s*([-*•–]|\d+[.)]|[a-z][.)])\s/i;

function unwrap(lines) {
  const out = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    const joinable = prev && line.trim() && prev.trim() && !LIST_START.test(line) && prev.length >= 50 && !/[.!?:;]$/.test(prev.trim());
    if (joinable) out[out.length - 1] = `${prev.trimEnd()} ${line.trim()}`;
    else out.push(line);
  }
  return out;
}

export function compactForChat(text = "") {
  let lines = String(text).replace(/\r\n/g, "\n").split("\n");
  // Mobile footers anywhere in the tail.
  lines = lines.filter((l) => !FOOTER.test(l.trim()));
  const firstIdx = lines.findIndex((l) => l.trim());
  if (firstIdx >= 0 && GREETING.test(lines[firstIdx].trim())) lines.splice(firstIdx, 1);
  // Sign-off: a closing line among the last 6 non-empty lines, followed only by short lines (a name).
  const nonEmpty = lines.map((l, i) => [l.trim(), i]).filter(([l]) => l);
  for (const [l, i] of nonEmpty.slice(-6)) {
    if (CLOSING.test(l) && l.length <= 60 && nonEmpty.filter(([, j]) => j > i).every(([x]) => x.length <= 40)) {
      lines = lines.slice(0, i);
      break;
    }
  }
  const compact = unwrap(lines).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return compact || String(text).trim(); // never hide a message that is only "Thanks!"
}
