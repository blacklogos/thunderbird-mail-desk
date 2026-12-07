// Canned replies: typed as "/word" at the start of the reply box. Pure.
// snippet: { id, name, text, channelId? } (no channelId: every channel)

export const snippetQuery = (value) => value.match(/^\/(\S*)$/)?.[1].toLowerCase() ?? null;

// "/chao" finds "Chào": compare without tone marks (đ has no decomposition).
const fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export function matchSnippets(snippets, query, channelId) {
  return snippets
    .filter((s) => !s.channelId || s.channelId === channelId)
    .filter((s) => !query || fold(s.name).includes(fold(query)))
    .sort((a, b) => Number(!!b.channelId) - Number(!!a.channelId) || a.name.localeCompare(b.name, "vi"));
}

// Vietnamese order is family name first, given name last ("Võ Minh Trí" -> "Trí");
// western order is given name first ("Tri Vo" -> "Tri", "Dan at SimpleBits" -> "Dan").
const VN_FAMILY = /^(nguyen|tran|le|pham|hoang|huynh|phan|vu|vo|dang|bui|do|ho|ngo|duong|ly|dinh|truong|lam|mai|ta|trinh|cao|luong|ha|thai|van)$/;

export function givenName(name = "") {
  const words = name.replace(/[<"(].*$/, "").trim().split(/\s+/).filter((w) => /\p{L}/u.test(w));
  if (!words.length || words[0].includes("@")) return "";
  return words.length > 1 && VN_FAMILY.test(fold(words[0])) ? words[words.length - 1] : words[0];
}

// {tên} becomes the other person's given name, or "bạn" when unknown.
export function fillSnippet(text, { name = "" } = {}) {
  return text.replace(/\{tên\}/g, givenName(name) || "bạn");
}

// Menu preview: the text after the line the name came from.
export const snippetPreview = (s) => s.text.split("\n").slice(1).join(" ").trim() || s.text;

// Name a new snippet after the first line of its text.
export function newSnippet(text, channelId, now = Date.now()) {
  const name = text.trim().split("\n")[0].slice(0, 40);
  return { id: `s${now}`, name, text: text.trim(), ...(channelId ? { channelId } : {}) };
}
