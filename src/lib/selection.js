// Multi-select rules for thread lists and board columns (Finder style).
// plain click: only this one · ⌘/Ctrl click: toggle one · Shift click: range from
// the anchor within the same list (⌘+Shift adds the range to the selection).

export function nextSelection(selected, anchor, listKeys, key, { shift = false, toggle = false } = {}) {
  const a = listKeys.indexOf(anchor);
  const b = listKeys.indexOf(key);
  if (shift && a >= 0 && b >= 0) {
    const range = listKeys.slice(Math.min(a, b), Math.max(a, b) + 1);
    return { selected: new Set(toggle ? [...selected, ...range] : range), anchor };
  }
  if (toggle) {
    const next = new Set(selected);
    next.has(key) ? next.delete(key) : next.add(key);
    return { selected: next, anchor: key };
  }
  return { selected: new Set([key]), anchor: key };
}

// What a drag carries: the whole selection if the grabbed card is part of it.
export const dragKeys = (selected, key) => (selected.has(key) ? [...selected] : [key]);
