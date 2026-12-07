// Smart views: cross-channel lists derived from thread status and timing.
// Pure; threads come from groupThreads (status, lastDate, lastInbound).

const HOUR = 3600000;
const DAY = 24 * HOUR;
const inboundAt = (t) => (t.lastInbound ? new Date(t.lastInbound.date).getTime() : t.lastDate);

export const SMART_VIEWS = [
  { id: "smart:awaiting", name: "Chờ trả lời", hint: "Open, chờ lâu nhất lên đầu",
    keep: (t) => t.status === "open", sort: (a, b) => inboundAt(a) - inboundAt(b) },
  { id: "smart:overdue", name: "Quá 24 giờ", hint: "Open, khách chờ hơn 24 giờ",
    keep: (t, now) => t.status === "open" && now - inboundAt(t) > DAY, sort: (a, b) => inboundAt(a) - inboundAt(b) },
  { id: "smart:stale", name: "Sắp nguội", hint: "Waiting hơn 3 ngày chưa thấy hồi âm",
    keep: (t, now) => t.status === "waiting" && now - t.lastDate > 3 * DAY, sort: (a, b) => a.lastDate - b.lastDate },
  { id: "smart:resolved", name: "Vừa xong", hint: "Done trong 7 ngày qua",
    keep: (t, now) => t.status === "done" && now - t.lastDate < 7 * DAY, sort: (a, b) => b.lastDate - a.lastDate },
  { id: "smart:snoozed", name: "Đang hoãn", hint: "Thread đã hoãn, sắp đến hạn lên đầu", snoozed: true,
    keep: (t) => t.snoozed > 0, sort: (a, b) => a.snoozed - b.snoozed },
];

export const smartView = (id) => SMART_VIEWS.find((v) => v.id === id);

// Merge thread lists from several channels: the same subject seen in two channels
// is one thread; keep the copy with more messages.
export function mergeThreads(lists) {
  const byKey = new Map();
  for (const t of lists.flat()) {
    const have = byKey.get(t.key);
    if (!have || t.messages.length > have.messages.length) byKey.set(t.key, t);
  }
  return [...byKey.values()];
}

export function applyView(view, threads, now = Date.now()) {
  return threads.filter((t) => !t.bulk && (view.snoozed || !t.snoozed) && view.keep(t, now)).sort(view.sort);
}
