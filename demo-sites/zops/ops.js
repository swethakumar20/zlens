// ops.js - zOps shared code: sample data (kept in the browser), layout, drawer, modals and actions.
// All students are fictional sample data for the demo.

// ---------- Data ----------
var FEES = { "Generative AI Engineering": 49999, "Data Science with Python": 34999, "Agentic AI & LangGraph": 39999,
  "Full-Stack with React & FastAPI": 44999, "Prompt Engineering Essentials": 9999, "MLOps on the Cloud": 29999 };
var MENTORS = { "Arjun K.": "Lead Data Scientist", "Priya R.": "AI Engineer", "Sanjay M.": "Cloud Architect",
  "Nisha V.": "Full-Stack Lead", "Divya L.": "Product Analyst" };
var STORE_KEY = "zops_v2";

function seed() {
  var rows = [
    ["STU-2401", "Ananya Sharma", "Data Science with Python", "Course completion", "Arjun K.", "2026-08-01", "2026-11-30", 100, 1],
    ["STU-2402", "Rohit Verma", "Generative AI Engineering", "Internship", "Priya R.", "2026-07-15", "2026-12-10", 100, 0.6],
    ["STU-2403", "Meera Iyer", "Full-Stack with React & FastAPI", "Course completion", "Nisha V.", "2026-08-10", "2026-12-15", 100, 1],
    ["STU-2404", "Karthik Raja", "MLOps on the Cloud", "Course completion", "Sanjay M.", "2026-09-01", "2026-12-31", 72, 1],
    ["STU-2405", "Fathima Noor", "Agentic AI & LangGraph", "Internship", "Priya R.", "2026-09-10", "2026-12-05", 100, 0],
    ["STU-2406", "Vikram Das", "Data Science with Python", "Course completion", "Arjun K.", "2026-08-01", "2026-11-30", 100, 1],
    ["STU-2407", "Sneha Pillai", "Prompt Engineering Essentials", "Course completion", "Divya L.", "2026-11-01", "2026-11-28", 100, 1],
    ["STU-2408", "Arun Kumar", "Generative AI Engineering", "Internship", "Priya R.", "2026-07-15", "2026-12-10", 64, 0.5],
    ["STU-2409", "Lakshmi Menon", "Full-Stack with React & FastAPI", "Internship", "Nisha V.", "2026-08-10", "2026-12-15", 100, 1],
    ["STU-2410", "Imran Shaikh", "MLOps on the Cloud", "Course completion", "Sanjay M.", "2026-09-01", "2026-12-31", 88, 0.4],
    ["STU-2411", "Divya Nair", "Data Science with Python", "Internship", "Arjun K.", "2026-08-01", "2026-11-30", 100, 1],
    ["STU-2412", "Harish Gupta", "Prompt Engineering Essentials", "Course completion", "Divya L.", "2026-11-01", "2026-11-28", 100, 0]
  ];
  var students = rows.map(function (r, i) {
    var fee = FEES[r[2]], paid = Math.round(fee * r[8]);
    var s = { id: r[0], name: r[1], email: r[1].split(" ")[0].toLowerCase() + "@example.com", phone: "+91 98400 1" + String(1200 + i),
      program: r[2], type: r[3], mentor: r[4], start: r[5], end: r[6], completion: r[7], fee: fee, paid: paid,
      payments: paid ? [{ amount: paid, date: "2026-12-0" + (1 + (i % 8)), mode: ["UPI", "Bank transfer", "Card"][i % 3] }] : [],
      submitted: "2026-12-" + String(5 + i).padStart(2, "0"), certificate: null,
      history: [{ date: "2026-12-" + String(5 + i).padStart(2, "0"), text: "Submitted by mentor " + r[4] }] };
    if (paid) s.history.push({ date: s.payments[0].date, text: "Payment ₹" + inr(paid) + " received" });
    return s;
  });
  ["STU-2406", "STU-2411"].forEach(function (id, k) {
    var s = students.filter(function (x) { return x.id === id; })[0];
    s.certificate = { no: "PIB-CERT-2026-09" + (18 + k), issued: "2026-12-1" + (6 + k) };
    s.history.push({ date: s.certificate.issued, text: "Certificate issued" });
  });
  return { students: students, activity: [
    { t: "2026-12-17", i: "★", text: "Certificate issued to Divya Nair" },
    { t: "2026-12-16", i: "★", text: "Certificate issued to Vikram Das" },
    { t: "2026-12-15", i: "✎", text: "Harish Gupta submitted by Divya L." },
    { t: "2026-12-14", i: "₹", text: "Payment received from Imran Shaikh" }] };
}
function load() {
  try { var d = JSON.parse(localStorage.getItem(STORE_KEY)); if (d && d.students) return d; } catch (e) {}
  var d2 = seed(); save(d2); return d2;
}
function save(d) { localStorage.setItem(STORE_KEY, JSON.stringify(d)); }
function find(d, id) { return d.students.filter(function (s) { return s.id === id; })[0]; }
function today() { return new Date().toISOString().slice(0, 10); }
function inr(n) { return Number(n).toLocaleString("en-IN"); }
function due(s) { return Math.max(0, s.fee - s.paid); }
function payStatus(s) { return s.paid >= s.fee ? "paid" : s.paid > 0 ? "partial" : "pending"; }
function certStatus(s) { return s.certificate ? "issued" : (s.completion >= 100 && payStatus(s) === "paid") ? "ready" : "blocked"; }
function blockReason(s) {
  var r = [];
  if (s.completion < 100) r.push(s.completion + "% complete");
  if (payStatus(s) !== "paid") r.push("₹" + inr(due(s)) + " due");
  return r.join(" · ");
}
function initials(n) { return n.split(" ").map(function (p) { return p[0]; }).join("").slice(0, 2).toUpperCase(); }
function pill(cls, text) { return '<span class="pill ' + cls + '">' + text + "</span>"; }
var LABEL = { paid: "Paid", partial: "Partial", pending: "Pending", issued: "Issued", ready: "Ready", blocked: "Blocked" };
function track(name, props) { if (window.zlens) window.zlens.track(name, props || {}); }
function log(d, icon, text) { d.activity.unshift({ t: today(), i: icon, text: text }); d.activity = d.activity.slice(0, 30); }
function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

// ---------- Layout ----------
var NAV = [["/", "▦", "Dashboard"], ["/students", "☰", "Students"], ["/mentors", "✎", "Submissions"],
  ["/payments", "₹", "Payments"], ["/certificates", "★", "Certificates"], ["/directory", "◎", "Mentors"]];

function layout(active) {
  var d = load();
  var counts = { "/payments": d.students.filter(function (s) { return payStatus(s) !== "paid"; }).length,
    "/certificates": d.students.filter(function (s) { return certStatus(s) === "ready"; }).length };
  document.getElementById("side").innerHTML =
    '<div class="logo"><a href="/"><img src="proitbridge-logo.png" alt="PROITBRIDGE"></a><div class="portal">zOps · Operations</div></div><nav>' +
    NAV.map(function (n) {
      return '<a href="' + n[0] + '" class="' + (n[2] === active ? "active" : "") + '"><span class="ico">' + n[1] + "</span>" + n[2] +
        (counts[n[0]] ? '<span class="count">' + counts[n[0]] + "</span>" : "") + "</a>";
    }).join("") + "</nav>" +
    '<div class="side-card"><b>How it works</b><ol><li>Mentor submits</li><li>Finance confirms</li><li>Ops issues certificate</li></ol></div>';
  document.getElementById("top").innerHTML =
    '<form class="search" action="/students"><span>⌕</span><input name="q" placeholder="Search students, IDs, programs" aria-label="Search students"></form>' +
    '<div class="user"><span class="status"><i></i>Mentor data synced</span><div class="avatar" title="Operations team">OP</div></div>';
  document.body.insertAdjacentHTML("beforeend",
    '<div class="overlay" id="overlay"></div><aside class="drawer" id="drawer"></aside>' +
    '<div class="modal" id="modal"><div class="modal-box" id="modal-box"></div></div><div class="toast" id="toast"><i>✓</i><span></span></div>');
  document.getElementById("overlay").addEventListener("click", closeAll);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeAll(); });
  document.querySelectorAll(".card, .kpi").forEach(function (el, i) { el.classList.add("reveal"); el.style.animationDelay = Math.min(i * 50, 400) + "ms"; });
}

function toast(msg) {
  var t = document.getElementById("toast");
  t.querySelector("span").textContent = msg;
  t.classList.add("on");
  clearTimeout(t._h);
  t._h = setTimeout(function () { t.classList.remove("on"); }, 2600);
}
function countUp(el, to, prefix) {
  prefix = prefix || "";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = prefix + inr(to); return; }
  var start = performance.now(), dur = 900;
  (function step(now) {
    var p = Math.min(1, (now - start) / dur), v = Math.round(to * (1 - Math.pow(1 - p, 3)));
    el.textContent = prefix + inr(v);
    if (p < 1) requestAnimationFrame(step);
  })(start);
}

// ---------- Drawer, modal ----------
function closeAll() {
  ["overlay", "drawer", "modal"].forEach(function (id) { var e = document.getElementById(id); if (e) e.classList.remove("on"); });
  var cm = document.getElementById("cert-modal"); if (cm) cm.remove();
}
function openModal(html) {
  document.getElementById("modal-box").innerHTML = html;
  document.getElementById("modal").classList.add("on");
  document.getElementById("overlay").classList.add("on");
  var f = document.querySelector("#modal-box input, #modal-box select"); if (f) setTimeout(function () { f.focus(); }, 120);
}

function openStudent(id) {
  var d = load(), s = find(d, id);
  if (!s) return;
  track("student_viewed", { status: certStatus(s) });
  var st = certStatus(s), ps = payStatus(s);
  var actions = [];
  if (ps !== "paid") actions.push('<button class="btn btn-navy btn-sm" onclick="recordPayment(\'' + s.id + '\')">Record payment</button>',
    '<button class="btn btn-ghost btn-sm" onclick="sendReminder(\'' + s.id + '\')">Send reminder</button>');
  if (st === "ready") actions.push('<button class="btn btn-sky btn-sm" onclick="issueCert(\'' + s.id + '\')">Issue certificate</button>');
  if (st === "issued") actions.push('<button class="btn btn-ghost btn-sm" onclick="showCert(\'' + s.id + '\')">View certificate</button>');
  document.getElementById("drawer").innerHTML =
    '<div class="drawer-head" style="position:relative"><button class="close" onclick="closeAll()" aria-label="Close">✕</button>' +
    "<small>" + s.id + " · " + s.type + '</small><h2>' + esc(s.name) + "</h2><small>" + esc(s.email) + " · " + esc(s.phone) + "</small></div>" +
    '<div class="drawer-body">' +
    '<div class="actions">' + (actions.join("") || '<span class="muted">All done for this student</span>') + "</div>" +
    '<div class="card" style="box-shadow:none"><div class="facts">' +
    "<div><small>Program</small><b>" + s.program + "</b></div><div><small>Mentor</small><b>" + s.mentor + "</b></div>" +
    "<div><small>Period</small><b>" + s.start + " → " + s.end + "</b></div><div><small>Certificate</small>" + pill(st, LABEL[st]) + "</div>" +
    '<div><small>Course progress</small><div class="progress" style="width:100%;margin-top:6px"><i style="width:' + s.completion + '%"></i></div><b>' + s.completion + "%</b></div>" +
    "<div><small>Fees</small><b>₹" + inr(s.paid) + " / ₹" + inr(s.fee) + "</b> " + pill(ps, LABEL[ps]) + "</div></div></div>" +
    "<div><h3 style=\"margin:0 0 10px\">Timeline</h3><div class=\"timeline\">" +
    s.history.slice().reverse().map(function (h) { return "<div>" + esc(h.text) + "<small>" + h.date + "</small></div>"; }).join("") + "</div></div></div>";
  document.getElementById("drawer").classList.add("on");
  document.getElementById("overlay").classList.add("on");
}

// ---------- Actions ----------
function recordPayment(id) {
  var d = load(), s = find(d, id);
  track("record_payment_open");
  openModal("<h3>Record payment</h3><p>" + esc(s.name) + " · ₹" + inr(due(s)) + " due</p>" +
    '<form class="form" id="pay-form"><label>Amount (₹)<input name="amount" type="number" min="1" max="' + due(s) + '" value="' + due(s) + '" required></label>' +
    '<div class="r2"><label>Mode<select name="mode"><option>UPI</option><option>Bank transfer</option><option>Card</option><option>Cash</option></select></label>' +
    '<label>Date<input name="date" type="date" value="' + today() + '" required></label></div>' +
    '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeAll()">Cancel</button><button class="btn btn-navy">Save payment</button></div></form>');
  document.getElementById("pay-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, amt = Math.min(Number(f.amount.value), due(s)), d2 = load(), s2 = find(d2, id);
    s2.paid += amt;
    s2.payments.push({ amount: amt, date: f.date.value, mode: f.mode.value });
    s2.history.push({ date: f.date.value, text: "Payment ₹" + inr(amt) + " received (" + f.mode.value + ")" });
    log(d2, "₹", "Payment ₹" + inr(amt) + " from " + s2.name);
    save(d2);
    track("payment_recorded", { full: s2.paid >= s2.fee });
    closeAll(); toast(s2.paid >= s2.fee ? "Fully paid · ready for certificate" : "Payment saved");
    refresh();
  });
}
function sendReminder(id) {
  var d = load(), s = find(d, id);
  s.history.push({ date: today(), text: "Payment reminder sent" });
  log(d, "✉", "Reminder sent to " + s.name);
  save(d); track("reminder_sent");
  toast("Reminder sent to " + s.name.split(" ")[0]);
  refresh();
}
function issueCert(id, silent) {
  var d = load(), s = find(d, id);
  if (certStatus(s) !== "ready") return false;
  var n = d.students.filter(function (x) { return x.certificate; }).length + 920;
  s.certificate = { no: "PIB-CERT-2026-0" + n, issued: today() };
  s.history.push({ date: today(), text: "Certificate issued · " + s.certificate.no });
  log(d, "★", "Certificate issued to " + s.name);
  save(d); track("certificate_issued", { type: s.type });
  if (!silent) { closeAll(); toast("Certificate issued"); refresh(); setTimeout(function () { showCert(id); }, 250); }
  return true;
}
function issueAllReady() {
  var d = load(), ready = d.students.filter(function (s) { return certStatus(s) === "ready"; });
  if (!ready.length) { toast("No certificates are ready"); return; }
  ready.forEach(function (s) { issueCert(s.id, true); });
  track("bulk_issue", { count: ready.length });
  toast(ready.length + " certificates issued");
  refresh();
}
function showCert(id) {
  var s = find(load(), id);
  closeAll();
  document.body.insertAdjacentHTML("beforeend",
    '<div class="modal on" id="cert-modal"><div class="modal-box cert-wrap" style="opacity:1;transform:none">' +
    '<div class="cert"><img src="proitbridge-logo.png" alt="PROITBRIDGE"><div class="t">CERTIFICATE OF ' + (s.type === "Internship" ? "INTERNSHIP" : "COMPLETION") + "</div>" +
    '<div class="for">This certifies that</div><div class="who">' + esc(s.name) + '</div><div class="for">has successfully completed <b>' + s.program +
    "</b><br>" + s.start + " to " + s.end + '</div><div class="sign"><div>' + s.certificate.no + "<b>Certificate No.</b></div><div>" + s.mentor +
    "<b>Mentor</b></div><div>" + s.certificate.issued + "<b>Date of issue</b></div></div></div>" +
    '<div class="modal-foot" style="padding:0 18px 18px"><button class="btn btn-ghost" onclick="closeAll()">Close</button>' +
    '<button class="btn btn-navy" data-zlens-event="certificate_printed" onclick="window.print()">Print / Save PDF</button></div></div></div>');
  document.getElementById("overlay").classList.add("on");
}
function exportCSV(rows, file) {
  var head = ["Student ID", "Name", "Email", "Phone", "Program", "Type", "Mentor", "Start", "End", "Completion %", "Fee", "Paid", "Due", "Payment", "Certificate"];
  var lines = [head].concat(rows.map(function (s) {
    return [s.id, s.name, s.email, s.phone, s.program, s.type, s.mentor, s.start, s.end, s.completion, s.fee, s.paid, due(s), LABEL[payStatus(s)], LABEL[certStatus(s)]];
  })).map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(","); });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
  a.download = file || "zops-students.csv";
  a.click();
  track("export_csv");
  toast("CSV downloaded");
}
// Each page defines its own render(); actions call refresh() to redraw it.
function refresh() { if (typeof render === "function") render(); layoutCounts(); }
function layoutCounts() {
  var d = load();
  var c = { "/payments": d.students.filter(function (s) { return payStatus(s) !== "paid"; }).length,
    "/certificates": d.students.filter(function (s) { return certStatus(s) === "ready"; }).length };
  document.querySelectorAll(".side nav a").forEach(function (a) {
    var k = a.getAttribute("href"), b = a.querySelector(".count");
    if (c[k]) { if (!b) { b = document.createElement("span"); b.className = "count"; a.appendChild(b); } b.textContent = c[k]; }
    else if (b) b.remove();
  });
}
function studentRow(s, extra) {
  return '<div class="row-item" style="cursor:pointer" onclick="openStudent(\'' + s.id + '\')"><div class="mini-av">' + initials(s.name) +
    '</div><div class="who"><b>' + esc(s.name) + "</b><small>" + s.program + "</small></div>" + (extra || "") + "</div>";
}
