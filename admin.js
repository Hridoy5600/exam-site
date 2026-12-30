// Admin panel: edit exam dates and save to /api/admin/exams (cookie session, see functions/api).
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const H = { "content-type": "application/json", "x-requested-with": "admin" };
let data = { exams: [], undated: [], source: "" }, base = "", kvOk = true, q = "";

const snapshot = () => JSON.stringify({ e: data.exams, u: data.undated });
const dirty = () => snapshot() !== base;
const setStatus = (msg, cls = "") => { $("status").textContent = msg; $("status").className = "status " + cls; };

async function api(path, opts = {}) {
  const res = await fetch("/api/admin/" + path, { credentials: "same-origin", ...opts });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "login") { show("login"); throw new Error("unauthorized"); }
  if (!res.ok) throw Object.assign(new Error(body.error || res.status), { status: res.status });
  return body;
}
function show(which) {
  $("login").hidden = which !== "login";
  $("panel").hidden = which !== "panel";
  $("logout").hidden = which !== "panel";
}
function refreshSave() { $("save").disabled = !dirty() || !kvOk; }

function rowHtml(r, i) {
  return `<div class="row" data-i="${i}">
    <label class="wide">বিশ্ববিদ্যালয়<input class="field" data-f="university" list="unis" value="${esc(r.university)}"></label>
    <label class="wide">ইউনিট<input class="field" data-f="unit" value="${esc(r.unit)}"></label>
    <label>শুরু<input class="field" type="date" data-f="start" value="${esc(r.start)}"></label>
    <label>শেষ (একদিন হলে একই)<input class="field" type="date" data-f="end" value="${esc(r.end || r.start)}"></label>
    <button class="btn btn-sm btn-danger del" data-del="${i}" aria-label="মুছুন">মুছুন</button></div>`;
}
function uRowHtml(r, i) {
  return `<div class="row u" data-u="${i}">
    <label>বিশ্ববিদ্যালয়<input class="field" data-f="university" value="${esc(r.university)}"></label>
    <label>ইউনিট<input class="field" data-f="unit" value="${esc(r.unit)}"></label>
    <label>কবে (নোট)<input class="field" data-f="note" value="${esc(r.note)}"></label>
    <button class="btn btn-sm btn-danger del" data-delu="${i}">মুছুন</button></div>`;
}
function render() {
  const order = data.exams.map((r, i) => i).sort((a, b) => (data.exams[a].start > data.exams[b].start ? 1 : data.exams[a].start < data.exams[b].start ? -1 : a - b));
  const shown = order.filter((i) => !q || `${data.exams[i].university} ${data.exams[i].unit}`.toLowerCase().includes(q));
  $("rows").innerHTML = shown.map((i) => rowHtml(data.exams[i], i)).join("") || '<p class="hint">কিছু পাওয়া যায়নি।</p>';
  $("urows").innerHTML = data.undated.map(uRowHtml).join("") || '<p class="hint">কোনোটি নেই।</p>';
  $("count").textContent = `${data.exams.length}টি`;
  $("unis").innerHTML = [...new Set(data.exams.map((r) => r.university))].map((u) => `<option value="${esc(u)}">`).join("");
  refreshSave();
}

async function load() {
  const d = await api("exams");
  data = { source: d.source, exams: d.exams.map((r) => ({ ...r })), undated: d.undated.map((r) => ({ ...r })) };
  base = snapshot();
  render();
}
async function start() {
  try {
    const s = await api("session");
    kvOk = s.kv; $("kv-warn").hidden = kvOk;
    show("panel"); await load();
  } catch (e) {
    if (e.message === "not_configured") { show("login"); $("login-err").textContent = "অ্যাডমিন পাসওয়ার্ড এখনো সেট করা হয়নি (README দেখুন)।"; }
    else if (e.message !== "unauthorized") { show("login"); $("login-err").textContent = "সংযোগ করা যায়নি।"; }
  }
}

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("login-err").textContent = "";
  try { await api("login", { method: "POST", headers: H, body: JSON.stringify({ password: $("pw").value }) }); $("pw").value = ""; start(); }
  catch (err) { $("login-err").textContent = err.message === "not_configured" ? "পাসওয়ার্ড সেট করা হয়নি।" : (err.message || "ব্যর্থ"); }
});
$("logout").addEventListener("click", async () => { await fetch("/api/admin/logout", { method: "POST", headers: H }); show("login"); });
$("a-q").addEventListener("input", (e) => { q = e.target.value.trim().toLowerCase(); render(); });
$("add").addEventListener("click", () => {
  const t = new Date().toISOString().slice(0, 10);
  data.exams.unshift({ university: "", unit: "", start: t, end: t }); q = ""; $("a-q").value = ""; render();
  document.querySelector('#rows [data-f="university"]')?.focus();
});
$("add-u").addEventListener("click", () => { data.undated.push({ university: "", unit: "", note: "" }); render(); });
document.addEventListener("input", (e) => {
  const f = e.target.dataset.f; if (!f) return;
  const row = e.target.closest(".row");
  if (row.dataset.i !== undefined) data.exams[row.dataset.i][f] = e.target.value;
  else data.undated[row.dataset.u][f] = e.target.value;
  row.classList.add("changed"); row.classList.remove("bad"); refreshSave(); setStatus("");
});
document.addEventListener("click", (e) => {
  const d = e.target.closest("[data-del]"), u = e.target.closest("[data-delu]");
  if (d) { const r = data.exams[d.dataset.del]; if (confirm(`"${r.university} (${r.unit})" মুছবেন?`)) { data.exams.splice(d.dataset.del, 1); render(); } }
  if (u) { data.undated.splice(u.dataset.delu, 1); render(); }
});
$("save").addEventListener("click", async () => {
  const bad = data.exams.findIndex((r) => !r.university.trim() || !r.unit.trim() || !r.start || (r.end && r.end < r.start));
  if (bad >= 0) { render(); document.querySelector(`[data-i="${bad}"]`)?.classList.add("bad"); setStatus("লাল ঘরটি ঠিক করুন (নাম, ইউনিট, তারিখ)।", "bad"); return; }
  $("save").disabled = true; setStatus("সেভ হচ্ছে…");
  try {
    const body = { source: data.source, exams: data.exams.map((r) => ({ ...r, end: r.end || r.start })), undated: data.undated };
    const r = await api("exams", { method: "PUT", headers: H, body: JSON.stringify(body) });
    setStatus(`সেভ হয়েছে (${r.updated})`, "ok"); await load();
  } catch (err) { setStatus(err.message || "সেভ হয়নি", "bad"); refreshSave(); }
});
addEventListener("beforeunload", (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ""; } });
start();
