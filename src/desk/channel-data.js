// Channel config (storage.local) and loading threads for each kind of channel:
// rule channels (mail sent to an alias or domain), folder channels and ★ Chats.

import { isBulkHeaders, isSkippedFolder, looksAutomated, matchesRule, oneWaySenders } from "../lib/channel-rules.js";
import { isFromMe } from "../lib/thread-model.js";
import { withTimeout } from "../lib/map-limit.js"; // header reads on unreachable IMAP mail can hang
import { parseAddress } from "../lib/mail-text.js";
import { validateConfig } from "../lib/desk-config.js";
import { CHATS_CHANNEL, loadChats, loadFolderThreads, onReset, queryAll, sinceDate, threadsWithReplies } from "./desk-data.js";

const CONFIG_KEY = "desk-config";
const BULK_KEY = "desk-bulk-senders"; // sender email -> true/false

export async function loadConfig() {
  const { [CONFIG_KEY]: raw } = await browser.storage.local.get(CONFIG_KEY);
  return raw ? validateConfig(raw) : null;
}

export async function saveConfig(config) {
  const clean = validateConfig(config);
  await browser.storage.local.set({ [CONFIG_KEY]: clean });
  return clean;
}

// Folder channels store a path; the folder id differs per machine, resolve it now.
async function folderId(channel) {
  const found = await browser.folders.query({ path: channel.folderPath });
  return found[0]?.id || null;
}

// Exact addresses use the fast recipients query. Domain rules have no index in
// Thunderbird, so one 90-day scan is shared by every domain channel until refresh.
let scanCache = null;
onReset(() => { scanCache = null; });
const scanAll = () => (scanCache ??= queryAll({ fromDate: sinceDate() }, 20000));

async function ruleMessages(match) {
  const fromDate = sinceDate();
  const parts = await Promise.all(match.recipients.map((recipients) => queryAll({ recipients, fromDate }, 3000)));
  if (match.domains.length) parts.push(await scanAll());
  const seen = new Set();
  return parts.flat().filter((m) => {
    if (seen.has(m.id) || isSkippedFolder(m) || !matchesRule(m, match)) return false;
    seen.add(m.id);
    return true;
  });
}

export async function loadChannelThreads(channel, myEmails) {
  if (channel.id === CHATS_CHANNEL.id) return loadChats(myEmails);
  if (channel.folderPath) {
    const id = await folderId(channel);
    if (!id) throw new Error(`Không thấy thư mục ${channel.folderPath} trên máy này`);
    return loadFolderThreads(id, myEmails);
  }
  return threadsWithReplies(await ruleMessages(channel.match), myEmails);
}


// Marks t.bulk. Cached verdicts (per sender) win; otherwise a network-free guess
// (automated address, or 3+ threads never answered). Only senders the guess calls
// "real" get a header read, because reading headers of a mail that is not kept
// offline downloads the whole message.
export async function markBulk(threads, myEmails) {
  const { [BULK_KEY]: cache = {} } = await browser.storage.local.get(BULK_KEY);
  // 5+ unanswered threads: a client chasing me rarely opens five new threads.
  const oneWay = oneWaySenders(threads, (m) => isFromMe(m, myEmails), 5);
  const pending = new Map(); // sender -> { m, threads }
  const recheck = new Map(); // hidden by the one-way guess: headers can bring them back
  const queue = (map, sender, m, t) => {
    const p = map.get(sender) || { m, threads: [] };
    p.threads.push(t);
    map.set(sender, p);
  };
  for (const t of threads) {
    const m = t.lastInbound;
    const sender = m && parseAddress(m.author).email;
    if (!sender) t.bulk = false;
    else if (sender in cache) t.bulk = cache[sender];
    else if (looksAutomated(sender)) t.bulk = true;
    else if (oneWay.has(sender)) { t.bulk = true; queue(recheck, sender, m, t); }
    else { t.bulk = false; queue(pending, sender, m, t); }
  }
  // Unclear senders first (they may be hiding newsletters), then the one-way guesses.
  return { guessed: threads.filter((t) => t.bulk).length, verify: [...pending, ...recheck] };
}

// Second pass, after the first draw: read headers for the unclear senders, three at
// a time, and save each verdict. Returns how many threads changed side.
export async function verifyBulk(verify) {
  const { [BULK_KEY]: cache = {} } = await browser.storage.local.get(BULK_KEY);
  let found = 0;
  for (let i = 0; i < verify.length; i += 3) {
    await Promise.all(verify.slice(i, i + 3).map(async ([sender, { m, threads: ts }]) => {
      try {
        const bulk = cache[sender] = isBulkHeaders(await withTimeout(browser.messages.getHeaders(m.id, { decodeHeaders: false }), 8000));
        for (const t of ts) {
          if (t.bulk !== bulk) found += 1;
          t.bulk = bulk;
        }
      } catch {} // unreadable or slow: keep showing it
    }));
    await browser.storage.local.set({ [BULK_KEY]: cache });
  }
  return found;
}
