// ভর্তি পরীক্ষার সময়সূচি — client-side app. No backend: data is data/exams.json,
// personal choices live in localStorage. See README.md ("Architecture").

const MONTHS = ["জানুয়ারি","ফেব্রুয়ারি","মার্চ","এপ্রিল","মে","জুন","জুলাই","আগস্ট","সেপ্টেম্বর","অক্টোবর","নভেম্বর","ডিসেম্বর"];
const DAYS = ["রবিবার","সোমবার","মঙ্গলবার","বুধবার","বৃহস্পতিবার","শুক্রবার","শনিবার"];
const SHORT = ["রবি","সোম","মঙ্গল","বুধ","বৃহ","শুক্র","শনি"];
const SAT_FIRST = [6, 0, 1, 2, 3, 4, 5];
const STAR_KEY = "exam-stars-v1";

const $ = (id) => document.getElementById(id);
const bn = (n) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dayNum = (s) => { const [y, m, d] = s.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const parts = (s) => { const [y, m, d] = s.split("-").map(Number); return { y, m: m - 1, d, w: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }; };
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;

const TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const TN = dayNum(TODAY);

const state = { q: "", uni: "", f: "all", view: "list", cal: null, day: null, exams: [], undated: [], meta: {} };
let stars = new Set();
try { stars = new Set(JSON.parse(localStorage.getItem(STAR_KEY) || "[]")); } catch { /* storage may be blocked */ }
const saveStars = () => { try { localStorage.setItem(STAR_KEY, JSON.stringify([...stars])); } catch { /* ignore */ } };

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast"; el.textContent = msg;
  $("toasts").append(el);
  setTimeout(() => el.remove(), 2600);
}

/* ---------- data ---------- */
async function load() {
  $("view").innerHTML = '<div class="list">' + '<div class="skel"></div>'.repeat(6) + "</div>";
  try {
    // Live data from the admin-managed API; falls back to the static file if the API is unavailable.
    let res = await fetch("/api/exams").catch(() => null);
    if (!res || !res.ok) res = await fetch("data/exams.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    state.meta = data;
    state.exams = data.exams.map((r, i) => {
      const a = dayNum(r.start), b = dayNum(r.end || r.start);
      return { id: `${r.start}|${r.university}|${r.unit}`, i, u: r.university, n: r.unit, s: r.start, e: r.end || r.start,
        status: TN > b ? "done" : TN >= a ? "live" : "up", left: a - TN };
    });
    state.undated = data.undated.map((r) => ({ id: `tbd|${r.university}`, u: r.university, n: r.unit, note: r.note }));
    const seen = [];
    [...state.exams, ...state.undated].forEach((x) => { if (!seen.includes(x.u)) seen.push(x.u); });
    $("uni").innerHTML = '<option value="">সব বিশ্ববিদ্যালয়</option>' + seen.map((u) => `<option value="${esc(u)}">${esc(u)}</option>`).join("");
    render();
  } catch {
    $("hero-count").innerHTML = '<div class="label">তথ্য লোড করা যায়নি।</div>';
    $("view").innerHTML = `<div class="state">${icon("i-warn")}<h3>তালিকা লোড হয়নি</h3><p>ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।</p><button class="btn btn-sm" id="retry">আবার চেষ্টা করুন</button></div>`;
    $("retry").addEventListener("click", load);
  }
}

/* ---------- helpers ---------- */
function clashes() {
  const byDay = {};
  state.exams.filter((x) => stars.has(x.id)).forEach((x) => {
    for (let k = dayNum(x.s); k <= dayNum(x.e); k++) (byDay[k] = byDay[k] || []).push(x);
  });
  const out = {};
  Object.values(byDay).forEach((l) => { if (l.length > 1) l.forEach((x) => { out[x.id] = true; }); });
  return out;
}
function matches(x) {
  if (state.uni && x.u !== state.uni) return false;
  if (state.q && !`${x.u} ${x.n}`.toLowerCase().includes(state.q.toLowerCase())) return false;
  if (state.f === "up" && x.status === "done") return false;
  if (state.f === "done" && x.status !== "done") return false;
  if (state.f === "mine" && !stars.has(x.id)) return false;
  return true;
}
function badge(x) {
  if (x.status === "done") return ["done", "সম্পন্ন"];
  if (x.status === "live") return ["live", "চলছে"];
  if (x.left === 0) return ["soon", "আজ"];
  if (x.left === 1) return ["soon", "আগামীকাল"];
  return [x.left <= 7 ? "soon" : "", `${bn(x.left)} দিন বাকি`];
}
const starBtn = (id) => `<button class="star" data-id="${esc(id)}" aria-pressed="${stars.has(id)}" aria-label="আমার তালিকায় যোগ বা বাদ দিন" title="আমার তালিকা">${icon("i-star")}</button>`;

function card(x, cl) {
  const a = parts(x.s), b = parts(x.e), single = x.s === x.e, [bc, bt] = badge(x);
  const cls = ["exam", x.status === "done" ? "done" : x.status === "live" ? "live" : x.left <= 7 ? "soon" : "", cl[x.id] ? "clash" : ""].join(" ");
  const when = single ? DAYS[a.w] : `${SHORT[a.w]} থেকে ${SHORT[b.w]}`;
  return `<article class="${cls}">
    <div class="date"><div class="d${single ? "" : " range"}">${single ? bn(a.d) : `${bn(a.d)}-${bn(b.d)}`}</div><div class="m">${MONTHS[a.m]}</div></div>
    <div class="info"><div class="u">${esc(x.u)}</div><div class="n">${esc(x.n)} · ${when}</div>${cl[x.id] ? '<div class="warn">একই দিনে আরেকটি তারকা-দেওয়া পরীক্ষা আছে</div>' : ""}</div>
    <div class="side"><span class="badge ${bc}">${bt}</span>${starBtn(x.id)}</div></article>`;
}
function tbdCard(t) {
  return `<article class="exam tbd"><div class="date"><div class="d">—</div></div>
    <div class="info"><div class="u">${esc(t.u)}</div><div class="n">${esc(t.n)} · ${esc(t.note)}</div></div>
    <div class="side"><span class="badge">তারিখ আসেনি</span>${starBtn(t.id)}</div></article>`;
}

/* ---------- render ---------- */
function renderTop() {
  const ex = state.exams, done = ex.filter((x) => x.status === "done").length;
  const live = ex.filter((x) => x.status === "live"), up = ex.filter((x) => x.status === "up").sort((a, b) => a.left - b.left);
  const box = $("hero-count");
  box.setAttribute("aria-busy", "false");
  if (live.length) {
    box.innerHTML = `<div class="label">এখন চলছে</div><div class="num">চলছে</div><ul>${live.map((x) => `<li>${esc(x.u)} <span>${esc(x.n)}</span></li>`).join("")}</ul>` +
      (up[0] ? `<p class="label" style="margin-top:12px">পরের পরীক্ষা ${bn(up[0].left)} দিন পরে</p>` : "");
  } else if (up.length) {
    const next = up[0], same = up.filter((x) => x.s === next.s), p = parts(next.s);
    const big = next.left === 0 ? "আজ" : next.left === 1 ? "কাল" : bn(next.left);
    box.innerHTML = `<div class="label">পরের পরীক্ষা · ${DAYS[p.w]}, ${bn(p.d)} ${MONTHS[p.m]}</div><div class="num">${big}${next.left > 1 ? "<small>দিন বাকি</small>" : ""}</div><ul>${same.map((x) => `<li>${esc(x.u)} <span>${esc(x.n)}</span></li>`).join("")}</ul>`;
  } else {
    box.innerHTML = '<div class="label">তারিখ-নির্ধারিত সব পরীক্ষা শেষ।</div>';
  }
  const mine = ex.filter((x) => stars.has(x.id)), t = parts(TODAY);
  $("summary").innerHTML = `<span class="pill">আজ <b>${bn(t.d)} ${MONTHS[t.m]} ${bn(t.y)}</b></span><span class="pill">সম্পন্ন <b>${bn(done)}</b></span><span class="pill">বাকি <b>${bn(ex.length - done)}</b></span><span class="pill">তারিখ অনির্ধারিত <b>${bn(state.undated.length)}</b></span><span class="pill">আমার তালিকা <b>${bn(mine.length)}</b></span>`;
}

function renderList() {
  const cl = clashes(), items = state.exams.filter(matches);
  const up = items.filter((x) => x.status !== "done").sort((a, b) => dayNum(a.s) - dayNum(b.s) || a.i - b.i);
  const fin = items.filter((x) => x.status === "done").sort((a, b) => dayNum(a.s) - dayNum(b.s) || a.i - b.i);
  const tbd = state.undated.filter((t) => state.f !== "done" && (state.f !== "mine" || stars.has(t.id)) && (!state.uni || t.u === state.uni) && (!state.q || `${t.u} ${t.n}`.toLowerCase().includes(state.q.toLowerCase())));
  let out = "";
  const groups = new Map();
  up.forEach((x) => { const p = parts(x.s), k = p.y * 12 + p.m; if (!groups.has(k)) groups.set(k, { p, l: [] }); groups.get(k).l.push(x); });
  [...groups.keys()].sort((a, b) => a - b).forEach((k) => {
    const g = groups.get(k);
    out += `<h3 class="month-title">${MONTHS[g.p.m]} ${bn(g.p.y)} <small>${bn(g.l.length)}টি পরীক্ষা</small></h3><div class="list">${g.l.map((x) => card(x, cl)).join("")}</div>`;
  });
  if (tbd.length) out += `<h3 class="month-title">তারিখ অনির্ধারিত <small>${bn(tbd.length)}টি</small></h3><div class="list">${tbd.map(tbdCard).join("")}</div>`;
  if (fin.length) out += `<h3 class="month-title">সম্পন্ন <small>${bn(fin.length)}টি, পুরোনো আগে</small></h3><div class="list">${fin.map((x) => card(x, cl)).join("")}</div>`;
  if (!out) {
    out = state.f === "mine" && !stars.size
      ? `<div class="state">${icon("i-star")}<h3>আপনার তালিকা এখনো খালি</h3><p>যে পরীক্ষায় বসবেন, তার পাশের ★ চাপুন।</p><button class="btn btn-sm" data-reset>সব পরীক্ষা দেখুন</button></div>`
      : `<div class="state">${icon("i-empty")}<h3>কিছু পাওয়া যায়নি</h3><p>অন্য নাম লিখে বা ফিল্টার বদলে দেখুন।</p><button class="btn btn-sm" data-reset>ফিল্টার মুছুন</button></div>`;
  }
  $("view").innerHTML = out;
}

function renderCal() {
  const months = [[2026, 11], [2027, 0], [2027, 1], [2027, 2], [2027, 3]], t = parts(TODAY);
  if (!state.cal) state.cal = months.find((m) => m[0] === t.y && m[1] === t.m) || months[0];
  const [y, m] = state.cal, cl = clashes();
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay(), dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), off = SAT_FIRST.indexOf(first);
  const byDay = {};
  state.exams.filter(matches).forEach((x) => { for (let k = dayNum(x.s); k <= dayNum(x.e); k++) (byDay[k] = byDay[k] || []).push(x); });
  let h = '<div class="cal-months" role="tablist">' + months.map((mm) => `<button class="chip" role="tab" data-cm="${mm[0]}-${mm[1]}" aria-selected="${mm[0] === y && mm[1] === m}">${MONTHS[mm[1]]} ${bn(mm[0])}</button>`).join("") + '</div><div class="cal-grid">';
  SAT_FIRST.forEach((w) => { h += `<div class="dow">${SHORT[w]}</div>`; });
  for (let i = 0; i < off; i++) h += '<div class="cell blank"></div>';
  for (let d = 1; d <= dim; d++) {
    const key = iso(y, m, d), k = dayNum(key), l = byDay[k] || [], mine = l.filter((x) => stars.has(x.id)).length;
    h += `<button class="cell${key === TODAY ? " today" : ""}${k < TN ? " past" : ""}${state.day === key ? " sel" : ""}" data-day="${key}" aria-label="${bn(d)} ${MONTHS[m]}, ${bn(l.length)}টি পরীক্ষা"><span class="num">${bn(d)}</span>${l.length ? `<span class="cnt">${bn(l.length)}টি</span>` : ""}${mine ? `<span class="cnt mine">★${bn(mine)}</span>` : ""}</button>`;
  }
  h += '</div><div id="daylist">';
  if (state.day) {
    const l = byDay[dayNum(state.day)] || [], p = parts(state.day);
    h += `<h3 class="month-title">${DAYS[p.w]}, ${bn(p.d)} ${MONTHS[p.m]} <small>${bn(l.length)}টি পরীক্ষা</small></h3>`;
    h += l.length ? `<div class="list">${l.map((x) => card(x, cl)).join("")}</div>` : `<div class="state">${icon("i-cal")}<p>এই দিনে কোনো পরীক্ষা নেই।</p></div>`;
  } else h += '<p class="state">কোনো তারিখে চাপ দিলে সেদিনের পরীক্ষা দেখাবে।</p>';
  $("view").innerHTML = h + "</div>";
}

function render() {
  renderTop();
  ["all", "up", "done", "mine"].forEach((k) => $("f-" + k).setAttribute("aria-pressed", state.f === k));
  $("v-list").setAttribute("aria-selected", state.view === "list");
  $("v-cal").setAttribute("aria-selected", state.view === "cal");
  state.view === "list" ? renderList() : renderCal();
}

/* ---------- .ics export of starred exams ---------- */
function exportIcs() {
  const mine = state.exams.filter((x) => stars.has(x.id));
  if (!mine.length) { toast("আগে কয়েকটি পরীক্ষায় ★ দিন"); return; }
  const fold = (s) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const addDay = (s) => { const d = new Date((dayNum(s) + 1) * 864e5); return d.toISOString().slice(0, 10).replace(/-/g, ""); };
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Admission Exam Schedule//BN//EN", "CALSCALE:GREGORIAN"];
  mine.forEach((x) => {
    lines.push("BEGIN:VEVENT", `UID:${dayNum(x.s)}-${x.i}@admission-schedule`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
      `DTSTART;VALUE=DATE:${x.s.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${addDay(x.e)}`,
      `SUMMARY:${fold(`ভর্তি পরীক্ষা: ${x.u} (${x.n})`)}`, "DESCRIPTION:তারিখ অফিসিয়াল নোটিশ দিয়ে মিলিয়ে নিন।", "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:আগামীকাল ভর্তি পরীক্ষা", "END:VALARM", "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "admission-exams.ics" });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`${bn(mine.length)}টি পরীক্ষার ফাইল নামানো হয়েছে`);
}

/* ---------- events ---------- */
$("q").addEventListener("input", (e) => { state.q = e.target.value.trim(); render(); });
$("uni").addEventListener("change", (e) => { state.uni = e.target.value; render(); });
["all", "up", "done", "mine"].forEach((k) => $("f-" + k).addEventListener("click", () => { state.f = k; render(); }));
$("v-list").addEventListener("click", () => { state.view = "list"; render(); });
$("v-cal").addEventListener("click", () => { state.view = "cal"; render(); });
$("ics").addEventListener("click", exportIcs);
$("view").addEventListener("click", (e) => {
  const s = e.target.closest(".star");
  if (s) {
    const id = s.dataset.id, had = stars.has(id);
    had ? stars.delete(id) : stars.add(id);
    saveStars(); render(); toast(had ? "তালিকা থেকে বাদ দেওয়া হয়েছে" : "আমার তালিকায় যোগ হয়েছে");
    return;
  }
  const c = e.target.closest("[data-cm]");
  if (c) { state.cal = c.dataset.cm.split("-").map(Number); state.day = null; render(); return; }
  const d = e.target.closest("[data-day]");
  if (d) { state.day = d.dataset.day; render(); return; }
  if (e.target.closest("[data-reset]")) { Object.assign(state, { q: "", uni: "", f: "all" }); $("q").value = ""; $("uni").value = ""; render(); }
});
$("menu").addEventListener("click", () => {
  const open = $("mmenu").classList.toggle("open");
  $("menu").setAttribute("aria-expanded", open);
});
$("mmenu").addEventListener("click", () => { $("mmenu").classList.remove("open"); $("menu").setAttribute("aria-expanded", "false"); });
$("theme").addEventListener("click", () => {
  const cur = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch { /* ignore */ }
});

load();
