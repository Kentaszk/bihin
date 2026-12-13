// 備品チェック：項目はここを書き換えるだけで増減できます
const SECTIONS = [
  { title: "在庫管理", items: [
    { name: "キャミ" }, { name: "下着", unit: "セット" }, { name: "ベビド" }, { name: "ショーパン" },
  ]},
  { title: "タオル・オイル", items: [
    { name: "オイルボトル" }, { name: "オイルパウチ", level: true }, { name: "防水" }, { name: "大判" }, { name: "フェイス" }, { name: "バスタオル" },
  ]},
  { title: "液体類", items: [
    { name: "マウスウォッシュ", level: true }, { name: "ローション", level: true }, { name: "ボディーソープ", level: true },
  ]},
  { title: "衣装", items: [
    { name: "そらいろセット" },
  ]},
  { title: "ドリンク類", items: [
    { name: "水" }, { name: "ビール" }, { name: "ハイボール" }, { name: "お茶" }, { name: "缶コーヒー" },
  ]},
];
// 残量で答える項目（level: true）の選択肢
const LEVELS = ["満タン", "多め", "半分", "少なめ", "なし"];
// 金庫：基準額と金種
const SAFE_BASE = 20000;
const BILLS = [10000, 5000, 1000, 500, 100];

const KEY = "bihin-v1";
const $ = s => document.querySelector(s);
const yen = n => n.toLocaleString("ja-JP");
const WD = "日月火水木金土";

let state = load();
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

function today() {
  const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

function stepper(id, label, unit, prev) {
  const row = document.createElement("div");
  row.className = "row";
  row.innerHTML = `
    <div class="name">${label}${unit ? `<small>（${unit}）</small>` : ""}
      ${prev != null ? `<span class="prev">前回 ${prev}</span>` : ""}</div>
    <div class="step">
      <button type="button" data-d="-1" aria-label="減らす">−</button>
      <input type="number" inputmode="numeric" min="0" id="${id}">
      <button type="button" data-d="1" aria-label="増やす">＋</button>
    </div>`;
  const inp = row.querySelector("input");
  inp.value = (state.counts && state.counts[id]) || 0;
  const mark = () => row.classList.toggle("changed", prev != null && Number(inp.value) !== prev);
  row.querySelectorAll("button").forEach(b => b.onclick = () => {
    inp.value = Math.max(0, (Number(inp.value) || 0) + Number(b.dataset.d)); update(); mark();
  });
  inp.oninput = () => { if (inp.value < 0) inp.value = 0; update(); mark(); };
  mark();
  return row;
}

function levelRow(id, label, prev) {
  const row = document.createElement("div");
  row.className = "row level";
  const cur = (state.counts && LEVELS.includes(state.counts[id])) ? state.counts[id] : "";
  row.innerHTML = `
    <div class="name">${label}<small>（残量）</small>
      ${prev ? `<span class="prev">前回 ${prev}</span>` : ""}</div>
    <input type="hidden" id="${id}" data-level="1" value="${cur}">
    <div class="chips">${LEVELS.map(l => `<button type="button" data-l="${l}"${l === cur ? ' class="on"' : ""}>${l}</button>`).join("")}</div>`;
  const inp = row.querySelector("input");
  row.querySelectorAll(".chips button").forEach(b => b.onclick = () => {
    inp.value = b.dataset.l;
    row.querySelectorAll(".chips button").forEach(x => x.classList.toggle("on", x === b));
    row.classList.toggle("changed", !!prev && inp.value !== prev);
    update();
  });
  row.classList.toggle("changed", !!prev && cur !== prev);
  return row;
}

function render() {
  const app = $("#app"); app.innerHTML = "";
  const prev = state.prev || {};
  SECTIONS.forEach(sec => {
    const c = document.createElement("section");
    c.className = "card";
    c.innerHTML = `<h2>${sec.title}</h2>`;
    sec.items.forEach(it => c.appendChild(it.level
      ? levelRow("i_" + it.name, it.name, prev["i_" + it.name])
      : stepper("i_" + it.name, it.name, it.unit, prev["i_" + it.name])));
    app.appendChild(c);
  });
  const s = document.createElement("section");
  s.className = "card";
  s.innerHTML = `<h2>金庫（基準 ${yen(SAFE_BASE)}円）</h2>`;
  BILLS.forEach(b => s.appendChild(stepper("b_" + b, yen(b) + "円", "枚", prev["b_" + b])));
  s.insertAdjacentHTML("beforeend",
    `<div class="safe-total"><span>合計</span><b id="safeTotal">0円</b></div><div class="diff" id="safeDiff"></div>`);
  app.appendChild(s);
}

function counts() {
  const c = {};
  document.querySelectorAll("#app input").forEach(i =>
    c[i.id] = i.dataset.level ? i.value : Math.max(0, Number(i.value) || 0));
  return c;
}

function update() {
  const c = counts();
  state.counts = c; state.staff = $("#staff").value; state.memo = $("#memo").value; save();
  const total = BILLS.reduce((s, b) => s + b * c["b_" + b], 0);
  $("#safeTotal").textContent = yen(total) + "円";
  const diff = total - SAFE_BASE;
  const d = $("#safeDiff");
  d.className = "diff " + (diff === 0 ? "ok" : "ng");
  d.textContent = diff === 0 ? "基準どおり" : `基準より ${diff > 0 ? "+" : "−"}${yen(Math.abs(diff))}円`;
  $("#report").textContent = buildReport(c, total, diff);
}

function buildReport(c, total, diff) {
  const dt = new Date($("#date").value + "T00:00:00");
  const ds = isNaN(dt) ? "" : `${dt.getMonth() + 1}/${dt.getDate()}（${WD[dt.getDay()]}）`;
  const L = [`【備品報告】${ds}`];
  if ($("#staff").value.trim()) L.push(`担当：${$("#staff").value.trim()}`);
  SECTIONS.forEach(sec => {
    L.push("", `■${sec.title}`);
    sec.items.forEach(it => L.push(it.level
      ? `${it.name}：${c["i_" + it.name] || "未確認"}`
      : `${it.name}：${c["i_" + it.name]}${it.unit || ""}`));
  });
  const parts = BILLS.filter(b => c["b_" + b] > 0).map(b => `${yen(b)}×${c["b_" + b]}`);
  L.push("", "■金庫", `金庫：${yen(total)}`);
  if (parts.length) L.push(parts.join("、"));
  if (diff !== 0) L.push(`※基準${yen(SAFE_BASE)}円より ${diff > 0 ? "+" : "−"}${yen(Math.abs(diff))}円`);
  const memo = $("#memo").value.trim();
  if (memo) L.push("", "■メモ", memo);
  return L.join("\n");
}

// 前回の報告文から数を読み込む
function parseReport(text) {
  const c = {};
  const norm = text.replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/:/g, "：");
  SECTIONS.forEach(sec => sec.items.forEach(it => {
    if (it.level) {
      const m = norm.match(new RegExp("^\\s*" + it.name + "\\s*：\\s*(" + LEVELS.join("|") + ")", "m"));
      if (m) c["i_" + it.name] = m[1];
      return;
    }
    const m = norm.match(new RegExp("^\\s*" + it.name + "\\s*：\\s*(\\d+)", "m"));
    if (m) c["i_" + it.name] = Number(m[1]);
  }));
  BILLS.forEach(b => {
    const m = norm.match(new RegExp("(?:^|[、,\\s])" + yen(b).replace(",", ",?") + "\\s*[×xX＊*]\\s*(\\d+)"));
    c["b_" + b] = m ? Number(m[1]) : 0;
  });
  return c;
}

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2000);
}

function copyText(text) {
  const ta = document.createElement("textarea");
  ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
  ta.remove();
  if (!ok && navigator.clipboard) { navigator.clipboard.writeText(text).catch(() => {}); ok = true; }
  return ok;
}

$("#copy").onclick = () => {
  update();
  if (copyText($("#report").textContent)) {
    state.prev = counts(); save(); render(); update();   // コピーした数を「前回」として残す
    toast("コピーしました");
  } else toast("コピーできませんでした。長押しで選んでください");
};
$("#load").onclick = () => {
  const c = parseReport($("#paste").value);
  if (!Object.keys(c).some(k => k.startsWith("i_"))) { toast("報告文が読み取れませんでした"); return; }
  state.counts = Object.assign({}, state.counts, c); state.prev = Object.assign({}, c); save();
  $("#paste").value = ""; render(); update(); toast("前回の数を読み込みました");
};
$("#clear").onclick = () => {
  if (!confirm("数をすべて0にしますか？")) return;
  state.counts = {}; save(); render(); update();
};

$("#date").value = today();
$("#staff").value = state.staff || "";
$("#memo").value = state.memo || "";
["#date", "#staff", "#memo"].forEach(s => $(s).addEventListener("input", update));
render(); update();
