// Loads the thread list for a channel or a smart view. The returned verify()
// runs the slower newsletter header checks; redraw when it reports changes.

import { CHATS_CHANNEL } from "./desk-data.js";
import { loadChannelThreads, markBulk, verifyBulk } from "./channel-data.js";
import { state } from "./desk-state.js";
import { applyThreadMeta, loadSmartPool } from "./power.js";

const none = async () => 0;

// -> { pool } for a smart view, { threads } for a channel; both with verify().
export async function loadList(channel) {
  if (channel.view) return loadSmartPool();
  const threads = await loadChannelThreads(channel, state.myEmails);
  for (const t of threads) t.channelId = channel.id;
  await applyThreadMeta(threads);
  if (channel.id === CHATS_CHANNEL.id) return { threads, verify: none };
  // Guess newsletters without network now, confirm unclear senders by headers later.
  const { verify } = await markBulk(threads, state.myEmails);
  return { threads, verify: () => verifyBulk(verify) };
}

export function setList(list) {
  if (list.pool) state.pool = list.pool;
  else state.threads = list.threads;
}
