import { expect, test } from "bun:test";
import { CHAT_TAG, sameThread, untaggedMembers, withChatTag } from "../src/lib/chat-tag.js";

test("sameThread ignores Re/TL prefixes and case", () => {
  expect(sameThread("Re: Báo giá Q4", "TL: báo giá q4")).toBe(true);
  expect(sameThread("Báo giá Q4", "Báo giá Q4 bổ sung")).toBe(false);
});

test("withChatTag adds once", () => {
  expect(withChatTag(["desk-open"])).toEqual(["desk-open", CHAT_TAG]);
  expect(withChatTag([CHAT_TAG])).toEqual([CHAT_TAG]);
});

test("untaggedMembers keeps exact thread matches without the tag", () => {
  const list = [
    { id: 1, subject: "Re: Hợp đồng", tags: [] },
    { id: 2, subject: "Hợp đồng", tags: [CHAT_TAG] },
    { id: 3, subject: "Hợp đồng mới", tags: [] }, // substring hit from query, different thread
  ];
  expect(untaggedMembers("Hợp đồng", list).map((m) => m.id)).toEqual([1]);
});
