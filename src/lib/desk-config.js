// Desk configuration: which channels exist and how they match mail. Stored in
// browser.storage.local, exported/imported as one JSON file for the next machine.

import { normalizeMatch } from "./channel-rules.js";
import { REPO_RE } from "./contact.js";

export const CONFIG_VERSION = 1;

export const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "kenh";

// A channel is either a rule channel { match } or a folder channel { folderPath, accountId }.
// Folder channels keep the path (ids differ between machines) and resolve it at load.
function normalizeChannel(c, i) {
  const name = String(c?.name || "").trim();
  if (!name) throw new Error(`Kênh thứ ${i + 1} chưa có tên`);
  const base = { id: c.id || `${c.folderPath ? "folder" : "rule"}:${slug(name)}`, name };
  if (REPO_RE.test(c.githubRepo || "")) base.githubRepo = c.githubRepo; // optional, for "Tạo GitHub issue"
  if (c.folderPath) return { ...base, folderPath: String(c.folderPath), accountName: c.accountName || "" };
  const match = normalizeMatch(c.match);
  if (!match.recipients.length && !match.domains.length) throw new Error(`Kênh "${name}" chưa có địa chỉ hay tên miền nào`);
  return { ...base, match };
}

// Throws a readable Vietnamese message on a bad file; returns a clean copy otherwise.
export function validateConfig(raw) {
  const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!obj || !Array.isArray(obj.channels)) throw new Error("File cấu hình không có danh sách kênh");
  const channels = obj.channels.map(normalizeChannel);
  const ids = new Set();
  for (const c of channels) {
    while (ids.has(c.id)) c.id += "-2";
    ids.add(c.id);
  }
  return { version: CONFIG_VERSION, channels, showBulk: Boolean(obj.showBulk), powerUser: Boolean(obj.powerUser) };
}

export const exportConfig = (config) => JSON.stringify({ ...validateConfig(config), exportedAt: new Date().toISOString() }, null, 2);
