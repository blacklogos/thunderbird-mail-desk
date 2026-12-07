import { expect, test } from "bun:test";
import { mapLimit } from "../src/lib/map-limit.js";

test("mapLimit keeps order and never exceeds the limit", async () => {
  let running = 0, peak = 0;
  const out = await mapLimit([5, 1, 4, 2, 3], 2, async (n) => {
    peak = Math.max(peak, ++running);
    await new Promise((r) => setTimeout(r, n));
    running--;
    return n * 10;
  });
  expect(out).toEqual([50, 10, 40, 20, 30]);
  expect(peak).toBe(2);
});

test("withTimeout rejects a promise that never settles", async () => {
  const { withTimeout } = await import("../src/lib/map-limit.js");
  await expect(withTimeout(new Promise(() => {}), 20)).rejects.toThrow("quá 0.02 giây");
  expect(await withTimeout(Promise.resolve(7), 20)).toBe(7);
});
