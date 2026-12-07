// Settings home (setup.html#settings, the desk's "Cài đặt" button): Power User
// switch, the saved channels, and the way into the channel wizard.

import { el } from "../desk/desk-view.js";

const POWER_FEATURES = "Thêm các danh sách theo dõi (Chờ trả lời, Quá 24 giờ, Sắp nguội, Vừa xong, Đang hoãn), "
  + "hoãn thread, ghi chú riêng không gửi đi, câu trả lời mẫu gõ /, và cột người gửi có nút tạo GitHub issue.";

const source = (c) => (c.folderPath ? `thư mục ${c.folderPath}` : [...c.match.recipients, ...c.match.domains.map((d) => `*@${d}`)].join(", "));

// ui: { config, savePower(on), editChannels(), exportConfig(), openDesk() }
export function settingsView(ui) {
  const power = Object.assign(el("input", { type: "checkbox", id: "power" }), {
    checked: Boolean(ui.config.powerUser),
    onchange: (e) => ui.savePower(e.target.checked),
  });
  return {
    body: [
      el("h3", {}, "Chế độ"),
      el("div", { class: "list" }, el("label", { class: "pick", for: "power" }, power, el("span", {}, "Power User"))),
      el("p", { class: "muted" }, POWER_FEATURES, " Tắt đi thì Mail Desk chỉ còn chat và bảng như cũ; ghi chú và giờ hoãn đã lưu vẫn còn, bật lại là thấy."),
      el("h3", {}, "Kênh"),
      el("ul", { class: "list" }, ...ui.config.channels.map((c) => el("li", {}, el("strong", {}, c.name), el("span", { class: "measured" }, source(c))))),
    ],
    actions: [
      el("span", { class: "row" },
        el("button", { class: "ghost", onclick: ui.editChannels }, "Sửa kênh"),
        el("button", { class: "ghost", onclick: ui.exportConfig }, "Xuất cấu hình")),
      el("button", { class: "primary", onclick: ui.openDesk }, "Mở Mail Desk"),
    ],
  };
}
