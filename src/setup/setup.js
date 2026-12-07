// First-run wizard: accounts, aliases, send identities, channels, done.
// Shown when storage has no channels. With #settings (the desk's "Cài đặt")
// it opens on the settings home instead, which leads into the same wizard.

import { el } from "../desk/desk-view.js";
import { exportConfig, validateConfig } from "../lib/desk-config.js";
import { loadChannelThreads, loadConfig, saveConfig } from "../desk/channel-data.js";
import { settingsView } from "./settings-view.js";
import { createIdentities, downloadJson, GMAIL_SEND_AS_HELP, isGmail, loadAccounts, openInBrowser, scanAliases } from "./setup-data.js";

const STEPS = ["Tài khoản", "Địa chỉ nhận mail", "Danh tính gửi", "Kênh", "Xong"];
const s = { mode: location.hash === "#settings" ? "settings" : "wizard", step: 0, accounts: [], scan: null, picks: [], accountFor: {}, makeIdentity: {}, config: null, saved: null, busy: "", error: "" };
const $ = (q) => document.querySelector(q);

// A pick is one ticked source: { kind: address|domain|folder, value, count, name, on }.
// Default channel name: the domain for a company alias, the local part on a public
// mail domain (yourname@gmail.com becomes "yourname"), the last folder segment.
const defaultName = (kind, value) => {
  if (kind === "folder") return value.replace(/^.*\//, "");
  if (kind === "domain") return value;
  const [local, domain] = value.split("@");
  return /^(gmail|googlemail|outlook|hotmail|yahoo|icloud)\./.test(domain) ? local : domain;
};
const pick = (kind, value, count = 0) => s.picks.find((p) => p.kind === kind && p.value === value)
  || s.picks[s.picks.push({ kind, value, count, name: defaultName(kind, value), on: false }) - 1];

// Existing or imported config: tick its sources and keep its channel names.
function picksFromConfig(config) {
  for (const c of config?.channels || []) {
    const ps = c.folderPath ? [pick("folder", c.folderPath)] : [...c.match.recipients.map((v) => pick("address", v)), ...c.match.domains.map((v) => pick("domain", v))];
    for (const p of ps) Object.assign(p, { on: true, name: c.name });
  }
}

// Picks that share a name become one channel.
function buildConfig() {
  const groups = new Map();
  for (const p of s.picks.filter((x) => x.on)) {
    const name = p.name.trim() || p.value;
    if (p.kind === "folder") { groups.set(`f:${p.value}`, { name, folderPath: p.value }); continue; }
    const g = groups.get(name) || { name, match: { recipients: [], domains: [] } };
    g.match[p.kind === "address" ? "recipients" : "domains"].push(p.value);
    groups.set(name, g);
  }
  return validateConfig({ channels: [...groups.values()], showBulk: s.config?.showBulk, powerUser: s.config?.powerUser });
}

const aliasesWithoutIdentity = () => s.picks.filter((p) => p.on && p.kind === "address" && !s.accounts.some((a) => a.identities.includes(p.value)));

async function go(step) {
  s.error = "";
  try {
    if (step === 1 && !s.scan) {
      s.busy = "Đang đọc mail 90 ngày qua để tìm các địa chỉ bạn nhận mail…";
      render();
      s.scan = await scanAliases(s.accounts);
      // First run: tick only addresses that already have a send identity.
      for (const a of s.scan.addresses) Object.assign(pick("address", a.email), { count: a.count, identity: a.identity }).on ||= !s.config && a.identity;
      for (const d of s.scan.domains) pick("domain", d.domain).count = d.count;
      for (const f of s.scan.folders) pick("folder", f.path);
    }
    if (step === 3) {
      const rows = aliasesWithoutIdentity().filter((p) => s.makeIdentity[p.value] !== false).map((p) => ({ email: p.value, accountId: s.accountFor[p.value] || s.accounts[0]?.id }));
      if (rows.length) { s.busy = "Đang tạo danh tính gửi…"; render(); await createIdentities(rows, s.accounts); }
    }
    if (step === 4) { s.saved = await saveConfig(buildConfig()); }
    s.step = step;
  } catch (e) {
    s.error = e?.message || String(e);
  }
  s.busy = "";
  render();
}

async function importFile(file) {
  try {
    s.config = validateConfig(await file.text());
    picksFromConfig(s.config);
    s.scan ??= { addresses: [], domains: [], folders: [], scanned: 0 };
    s.step = 2;
  } catch (e) {
    s.error = `Không đọc được file: ${e?.message || e}`;
  }
  render();
}

const check = (p, label, extra = "") => el("label", { class: "pick" },
  Object.assign(el("input", { type: "checkbox" }), { checked: p.on, onchange: (e) => { p.on = e.target.checked; } }),
  el("span", {}, label), extra ? el("span", { class: "measured" }, extra) : "");

const VIEWS = [
  () => s.accounts.length
    ? [el("p", {}, "Mail Desk dùng các tài khoản đã có trong Thunderbird:"),
      el("ul", { class: "list" }, ...s.accounts.map((a) => el("li", {}, el("strong", {}, a.name), el("span", { class: "measured" }, `${a.identities.length} danh tính`)))),
      el("p", { class: "muted" }, "Thiếu tài khoản? Thêm trong Thunderbird (Cài đặt tài khoản, Thêm tài khoản mail) rồi bấm Kiểm tra lại.")]
    : [el("p", {}, "Thunderbird chưa có tài khoản mail nào."), el("p", { class: "muted" }, "Mở Cài đặt tài khoản trong Thunderbird, thêm tài khoản (Gmail đăng nhập bằng Google), rồi bấm Kiểm tra lại.")],
  () => [el("p", {}, `Đã đọc ${s.scan.scanned} mail. Chọn những địa chỉ là của bạn, mỗi địa chỉ thành một kênh:`),
    el("div", { class: "list" }, ...s.picks.filter((p) => p.kind === "address").map((p) => check(p, p.value, `${p.identity ? "danh tính, " : ""}${p.count} mail`))),
    s.scan.domains.length ? el("p", { class: "muted" }, "Hoặc gom cả tên miền (mọi địa chỉ @tên-miền, kể cả địa chỉ mới sau này):") : "",
    el("div", { class: "list" }, ...s.picks.filter((p) => p.kind === "domain").map((p) => check(p, `*@${p.value}`, `${p.count} mail`))),
    s.picks.some((p) => p.kind === "folder") ? el("p", { class: "muted" }, "Thư mục Favorite (cách cũ, mỗi thư mục một kênh):") : "",
    el("div", { class: "list" }, ...s.picks.filter((p) => p.kind === "folder").map((p) => check(p, p.value))),
    addOwn()],
  () => {
    const rows = aliasesWithoutIdentity();
    if (!rows.length) return [el("p", {}, "Mọi địa chỉ đã có danh tính gửi: khi trả lời, Thunderbird tự chọn đúng địa chỉ From.")];
    return [el("p", {}, "Tạo danh tính gửi để khi trả lời, mail đi từ đúng địa chỉ khách đã gửi tới:"),
      el("div", { class: "list" }, ...rows.map((p) => el("div", { class: "pick" },
        Object.assign(el("input", { type: "checkbox", "aria-label": `Tạo danh tính cho ${p.value}` }), { checked: s.makeIdentity[p.value] !== false, onchange: (e) => { s.makeIdentity[p.value] = e.target.checked; } }),
        el("span", {}, p.value),
        s.accounts.length > 1 ? accountSelect(p.value) : "")) ),
      s.accounts.some(isGmail) ? el("p", { class: "muted" }, "Gmail chỉ gửi được từ alias sau khi bạn bật Send mail as trong Gmail (Cài đặt, Tài khoản). ",
        el("button", { class: "link", onclick: () => openInBrowser(GMAIL_SEND_AS_HELP) }, "Xem hướng dẫn của Google")) : ""];
  },
  () => [el("p", {}, "Đặt tên kênh. Các dòng cùng tên gộp thành một kênh."),
    el("div", { class: "list" }, ...s.picks.filter((p) => p.on).map((p) => el("label", { class: "pick name" },
      el("span", { class: "src" }, p.kind === "domain" ? `*@${p.value}` : p.value),
      Object.assign(el("input", { type: "text", "aria-label": `Tên kênh cho ${p.value}` }), { value: p.name, oninput: (e) => { p.name = e.target.value; } }))))],
  () => [el("p", {}, `Đã lưu ${s.saved.channels.length} kênh. Newsletter (mail có List-Unsubscribe) được ẩn, bật lại bằng nút Newsletter trong từng kênh.`),
    el("ul", { class: "list" }, ...s.saved.channels.map((c) => el("li", {}, el("strong", {}, c.name), el("span", { class: "measured", "data-count": c.id }, "đang đếm…")))),
    el("p", { class: "muted" }, "Dùng máy khác? Xuất cấu hình ra file, bên máy kia chọn Nhập file cấu hình ở bước đầu.")],
];

function addOwn() {
  const input = el("input", { type: "text", placeholder: "ban@ten-mien.vn hoặc *@ten-mien.vn", "aria-label": "Thêm địa chỉ hoặc tên miền" });
  const add = () => {
    const v = input.value.trim().toLowerCase();
    if (!v.includes("@")) return;
    const p = v.startsWith("*@") ? pick("domain", v.slice(2)) : pick("address", v);
    p.on = true;
    render();
  };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  return el("div", { class: "add" }, input, el("button", { class: "ghost", onclick: add }, "Thêm"));
}

function accountSelect(email) {
  const sel = el("select", { "aria-label": `Tài khoản gửi cho ${email}`, onchange: (e) => { s.accountFor[email] = e.target.value; } },
    ...s.accounts.map((a) => Object.assign(el("option", { value: a.id }, a.name), { selected: (s.accountFor[email] || s.accounts[0].id) === a.id })));
  return sel;
}

function actions() {
  const back = s.step > 0 && s.step < 4 ? el("button", { class: "ghost", onclick: () => go(s.step - 1) }, "Quay lại") : el("span");
  if (s.step === 0) {
    const file = el("input", { type: "file", accept: ".json,application/json", hidden: "", onchange: (e) => e.target.files[0] && importFile(e.target.files[0]) });
    return [el("span", { class: "row" }, el("button", { class: "ghost", onclick: () => file.click() }, "Nhập file cấu hình"), file,
      el("button", { class: "ghost", onclick: start }, "Kiểm tra lại")),
      el("button", { class: "primary", ...(s.accounts.length ? {} : { disabled: "" }), onclick: () => go(1) }, "Tiếp")];
  }
  if (s.step === 4) {
    return [el("button", { class: "ghost", onclick: () => downloadJson(exportConfig(s.saved), "mail-desk-config.json") }, "Xuất cấu hình"),
      el("button", { class: "primary", onclick: openDesk }, "Mở Mail Desk")];
  }
  const none = s.step === 1 && !s.picks.some((p) => p.on);
  return [back, el("button", { class: "primary", ...(none ? { disabled: "" } : {}), onclick: () => go(s.step + 1) }, s.step === 3 ? "Lưu kênh" : "Tiếp")];
}

const openDesk = () => location.assign("../desk/desk.html");

function settings() {
  return settingsView({
    config: s.config,
    savePower: async (on) => {
      try { s.config = await saveConfig({ ...s.config, powerUser: on }); } catch (e) { s.error = e?.message || String(e); render(); }
    },
    editChannels: () => { s.mode = "wizard"; s.step = 0; render(); },
    exportConfig: () => downloadJson(exportConfig(s.config), "mail-desk-config.json"),
    openDesk,
  });
}

function render() {
  const home = s.mode === "settings" && s.config?.channels.length;
  $("#steps").hidden = Boolean(home);
  if (home) {
    const v = settings();
    $("#title").textContent = "Cài đặt";
    $("#body").replaceChildren(...v.body);
    $("#actions").replaceChildren(...v.actions);
    $("#error").hidden = !s.error;
    $("#error").textContent = s.error;
    return;
  }
  $("#steps").replaceChildren(...STEPS.map((t, i) => el("li", i === s.step ? { "aria-current": "step" } : {}, t)));
  $("#title").textContent = STEPS[s.step];
  $("#body").replaceChildren(...(s.busy ? [el("p", { class: "muted" }, s.busy)] : VIEWS[s.step]()));
  $("#actions").replaceChildren(...(s.busy ? [] : actions()));
  $("#error").hidden = !s.error;
  $("#error").textContent = s.error;
  if (s.step === 4 && !s.busy) countChannels();
}

// Done step: thread counts per channel, one channel at a time.
async function countChannels() {
  const mine = new Set(s.accounts.flatMap((a) => a.identities));
  for (const c of s.saved.channels) {
    const n = await loadChannelThreads(c, mine).then((t) => `${t.length} thread trong 90 ngày`).catch((e) => `lỗi: ${e.message}`);
    const span = document.querySelector(`[data-count="${CSS.escape(c.id)}"]`);
    if (span) span.textContent = n;
  }
}

async function start() {
  s.error = "";
  try {
    s.accounts = await loadAccounts();
    s.config ??= await loadConfig();
    picksFromConfig(s.config);
  } catch (e) {
    s.error = e?.message || String(e);
  }
  render();
}

start();
