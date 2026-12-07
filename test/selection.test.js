import { expect, test } from "bun:test";
import { dragKeys, nextSelection } from "../src/lib/selection.js";

const list = ["a", "b", "c", "d", "e"];
const sorted = (s) => [...s].sort();

test("plain click selects one and sets the anchor", () => {
  expect(nextSelection(new Set(["c", "d"]), "c", list, "b")).toEqual({ selected: new Set(["b"]), anchor: "b" });
});

test("shift click selects the range from the anchor, either direction", () => {
  expect(sorted(nextSelection(new Set(["b"]), "b", list, "d", { shift: true }).selected)).toEqual(["b", "c", "d"]);
  expect(sorted(nextSelection(new Set(["d"]), "d", list, "a", { shift: true }).selected)).toEqual(["a", "b", "c", "d"]);
});

test("cmd click toggles, cmd+shift adds a range", () => {
  const one = nextSelection(new Set(["a"]), "a", list, "c", { toggle: true });
  expect(sorted(one.selected)).toEqual(["a", "c"]);
  expect(sorted(nextSelection(one.selected, "c", list, "e", { shift: true, toggle: true }).selected)).toEqual(["a", "c", "d", "e"]);
  expect(sorted(nextSelection(new Set(["a", "c"]), "c", list, "c", { toggle: true }).selected)).toEqual(["a"]);
});

test("shift click with the anchor in another column acts as a plain click", () => {
  expect(nextSelection(new Set(["x"]), "x", list, "c", { shift: true }).selected).toEqual(new Set(["c"]));
});

test("dragging a selected card carries the whole selection", () => {
  expect(sorted(dragKeys(new Set(["a", "c"]), "c"))).toEqual(["a", "c"]);
  expect(dragKeys(new Set(["a", "c"]), "b")).toEqual(["b"]);
});
