import { expect, test } from "bun:test";
import { compactForChat } from "../src/lib/chat-compact.js";

const MAIL = `Hi chị Hằng,

Em đã sửa trang họa sĩ, catalogue và trang tác phẩm theo 3 thư của chị
ngày 11.11, file PDF và ảnh từng trang đính kèm (khổ máy tính).

Trang họa sĩ
- Thanh mục thêm FOIRES.
- Œuvres làm giống lưới catalogue: 12 tranh (4 ngang, 3 dọc), cùng thẻ
và thông số như catalogue.

Em cảm ơn chị.
Em Trí`;

test("drops greeting and sign-off, re-joins hard wraps, keeps lists", () => {
  expect(compactForChat(MAIL)).toBe(`Em đã sửa trang họa sĩ, catalogue và trang tác phẩm theo 3 thư của chị ngày 11.11, file PDF và ảnh từng trang đính kèm (khổ máy tính).

Trang họa sĩ
- Thanh mục thêm FOIRES.
- Œuvres làm giống lưới catalogue: 12 tranh (4 ngang, 3 dọc), cùng thẻ và thông số như catalogue.`);
});

test("English sign-off and mobile footer", () => {
  expect(compactForChat("Hello Tri,\nSounds good, ship it.\n\nBest regards,\nAnna\n\nSent from my iPhone")).toBe("Sounds good, ship it.");
});

test("a message that is only a thank-you stays visible", () => {
  expect(compactForChat("Thanks!")).toBe("Thanks!");
});

test("closing word inside a long last paragraph is not cut", () => {
  const t = "Cảm ơn anh đã gửi bản nháp, em sẽ xem kỹ phần giá và phản hồi trước thứ Sáu nhé anh.";
  expect(compactForChat(t)).toBe(t);
});
