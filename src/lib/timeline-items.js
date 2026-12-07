// Timeline helpers for the conversation pane. Pure.

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function dayLabel(date, now = new Date()) {
  const d = new Date(date);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return "Hôm nay";
  if (sameDay(d, yesterday)) return "Hôm qua";
  const label = `${d.getDate()} thg ${d.getMonth() + 1}`;
  return d.getFullYear() === now.getFullYear() ? label : `${label}, ${d.getFullYear()}`;
}

// items sorted by date; inserts { day } before the first item of each new day.
export function withDayDividers(items, now = new Date()) {
  const out = [];
  let last = null;
  for (const it of items) {
    const d = new Date(it.date);
    if (!last || !sameDay(last, d)) out.push({ day: dayLabel(d, now) });
    out.push(it);
    last = d;
  }
  return out;
}

// "Nguyễn Văn An" -> "NA", "dan@example.com" -> "D", "" -> "?"
export function initials(name = "") {
  const words = name.replace(/[<>"@].*$/, "").trim().split(/\s+/).filter((w) => /\p{L}/u.test(w));
  if (!words.length) return (name.trim()[0] || "?").toUpperCase();
  const pick = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0][0];
  return pick.toUpperCase();
}
