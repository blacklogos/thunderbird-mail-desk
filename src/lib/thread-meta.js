// Per-thread data that lives only on this machine: snooze and private notes.
// meta: { [threadKey]: { snoozeUntil?: ms, notes?: [{ at, text }], events?: [{ at, text }] } }. Pure.

const at8 = (d) => { d.setHours(8, 0, 0, 0); return d.getTime(); };

export const SNOOZE_CHOICES = [
  { id: "tomorrow", label: "Đến 8 giờ sáng mai" },
  { id: "3d", label: "3 ngày" },
  { id: "monday", label: "Thứ Hai tới" },
];

export function snoozeUntil(choice, now = Date.now()) {
  const d = new Date(now);
  if (choice === "tomorrow") d.setDate(d.getDate() + 1);
  else if (choice === "3d") d.setDate(d.getDate() + 3);
  else if (choice === "monday") d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7));
  else throw new Error(`Không rõ mốc hoãn: ${choice}`);
  return at8(d);
}

// Sets t.notes, t.snoozed (wake time) or t.woke on each thread. Returns the keys
// whose snooze has run out, so the caller can reopen them and clear the date.
export function applyMeta(threads, meta, now = Date.now()) {
  const woke = [];
  for (const t of threads) {
    const m = meta[t.key] || {};
    t.notes = m.notes || [];
    t.events = m.events || [];
    t.snoozed = m.snoozeUntil > now ? m.snoozeUntil : 0;
    if (m.snoozeUntil && !t.snoozed) {
      t.woke = true;
      woke.push(t.key);
    }
  }
  return woke;
}

// Mail bubbles, notes and system events ("Chuyển sang Waiting") in one list, oldest first.
export function timeline(bubbles, notes = [], events = []) {
  const items = [...bubbles,
    ...notes.map((n) => ({ note: true, date: n.at, text: n.text })),
    ...events.map((e) => ({ event: true, date: e.at, text: e.text }))];
  return items.sort((a, b) => new Date(a.date) - new Date(b.date));
}
