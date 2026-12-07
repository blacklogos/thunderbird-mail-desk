// Thunderbird calls for the setup wizard: accounts, the 90-day alias scan,
// creating send identities. Never sends mail, never edits server settings.

import { suggestAliases } from "../lib/channel-rules.js";
import { loadFavoriteFolders, queryAll, sinceDate } from "../desk/desk-data.js";

// Mail accounts only ("none" is Local Folders).
export async function loadAccounts() {
  const all = await browser.accounts.list(true);
  return all.filter((a) => a.type !== "none" && a.type !== "local").map((a) => ({
    id: a.id, name: a.name, type: a.type,
    main: a.identities[0]?.email?.toLowerCase() || "",
    senderName: a.identities[0]?.name || "",
    identities: a.identities.map((i) => i.email.toLowerCase()),
  }));
}

// Addresses mail arrives at (besides each account's main address) + favorite folders.
export async function scanAliases(accounts) {
  const [messages, folders] = await Promise.all([queryAll({ fromDate: sinceDate() }, 20000), loadFavoriteFolders()]);
  return { ...suggestAliases(messages, accounts.map((a) => a.main), accounts.flatMap((a) => a.identities)), folders, scanned: messages.length };
}

// One identity per alias so Reply picks the right From. Returns what was created.
export async function createIdentities(rows, accounts) {
  const created = [];
  for (const { email, accountId } of rows) {
    const acct = accounts.find((a) => a.id === accountId);
    if (!acct || acct.identities.includes(email)) continue;
    await browser.identities.create(accountId, { email, name: acct.senderName });
    acct.identities.push(email);
    created.push(email);
  }
  return created;
}

// Gmail sends from an alias only after "Send mail as" is set up in Gmail itself.
export const isGmail = (acct) => /@(gmail|googlemail)\.com$/.test(acct?.main || "");
export const GMAIL_SEND_AS_HELP = "https://support.google.com/mail/answer/22370";
export const openInBrowser = (url) => browser.windows.openDefaultBrowser(url);

export function downloadJson(text, filename) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
