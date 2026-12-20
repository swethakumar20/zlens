// zForge demo site - shared layout, program data and interactions.
var PROGRAMS = [
  { id: "data", num: "01", title: "Data Analyst Career Track", track: "Data", weeks: 16, fee: 59999, mode: "Live online", start: "12 Jan 2027",
    desc: "Excel, SQL, Power BI and Python on real company datasets.", tools: ["SQL", "Power BI", "Python"],
    syllabus: ["Excel and business maths", "SQL from zero", "Power BI dashboards", "Python and pandas", "Statistics for decisions", "Capstone with a partner company"] },
  { id: "ai", num: "02", title: "AI Engineer Bootcamp", track: "AI", weeks: 20, fee: 89999, mode: "Hybrid", start: "19 Jan 2027",
    desc: "Build and deploy AI products, from prototype to production.", tools: ["Python", "LLMs", "FastAPI"],
    syllabus: ["Python for engineers", "Machine learning", "LLMs and RAG", "Agents", "APIs with FastAPI", "Deploy and monitor"] },
  { id: "cloud", num: "03", title: "Cloud & DevOps Pro", track: "Cloud", weeks: 14, fee: 69999, mode: "Live online", start: "26 Jan 2027",
    desc: "Automate deployments and run reliable systems on the cloud.", tools: ["AWS", "Docker", "Kubernetes"],
    syllabus: ["Linux and networking", "AWS core services", "Docker", "Kubernetes", "CI/CD pipelines", "Observability"] },
  { id: "fullstack", num: "04", title: "Full-Stack Developer", track: "Web", weeks: 18, fee: 74999, mode: "Hybrid", start: "2 Feb 2027",
    desc: "Ship complete web products with React, Node and PostgreSQL.", tools: ["React", "Node", "PostgreSQL"],
    syllabus: ["Modern JavaScript", "React", "Node and Express", "PostgreSQL", "Testing", "Team project"] },
  { id: "ml", num: "05", title: "Machine Learning Specialist", track: "AI", weeks: 16, fee: 79999, mode: "Live online", start: "9 Feb 2027",
    desc: "Models that work in the real world: features, tuning and MLOps.", tools: ["scikit-learn", "PyTorch", "MLflow"],
    syllabus: ["ML foundations", "Feature engineering", "Deep learning", "Model tuning", "MLOps", "Industry capstone"] },
  { id: "bi", num: "06", title: "Business Intelligence Lead", track: "Data", weeks: 10, fee: 39999, mode: "Weekend", start: "16 Jan 2027",
    desc: "Turn data into decisions with dashboards leaders actually use.", tools: ["Power BI", "Tableau", "DAX"],
    syllabus: ["KPI design", "Data modelling", "DAX", "Tableau", "Storytelling", "Executive dashboard project"] }
];
var MENTORS = [
  { i: "RK", name: "Rahul Kapoor", role: "Principal Data Engineer", co: "Ex-Flipkart", yrs: 12, bio: "Builds data platforms used by millions. Teaches SQL and pipelines.", prog: "data" },
  { i: "SN", name: "Sneha Nair", role: "AI Research Lead", co: "Ex-Microsoft", yrs: 10, bio: "Ships LLM products. Leads the AI Engineer capstones.", prog: "ai" },
  { i: "AM", name: "Arvind Menon", role: "Cloud Architect", co: "Ex-AWS", yrs: 14, bio: "Designs cloud systems for banks and startups.", prog: "cloud" },
  { i: "PJ", name: "Pooja Jain", role: "Engineering Manager", co: "Ex-Swiggy", yrs: 11, bio: "Hires developers and teaches what interviews really test.", prog: "fullstack" },
  { i: "KS", name: "Karthik S.", role: "ML Engineer", co: "Ex-Zoho", yrs: 9, bio: "Takes models from notebook to production.", prog: "ml" },
  { i: "MR", name: "Maya Rao", role: "Head of Analytics", co: "Ex-Deloitte", yrs: 13, bio: "Builds dashboards for leadership teams.", prog: "bi" },
  { i: "VT", name: "Vivek Tiwari", role: "Staff Engineer", co: "Ex-Google", yrs: 15, bio: "System design and code reviews.", prog: "fullstack" },
  { i: "NA", name: "Nandini A.", role: "Data Scientist", co: "Ex-Mu Sigma", yrs: 8, bio: "Statistics and storytelling with data.", prog: "data" }
];
function inr(n) { return "₹" + Number(n).toLocaleString("en-IN"); }
function param(n) { return new URLSearchParams(location.search).get(n); }
function prog(id) { return PROGRAMS.filter(function (p) { return p.id === id; })[0]; }
function track(name, props) { if (window.zlens) window.zlens.track(name, props || {}); }

function layout(active) {
  var links = [["/", "Home"], ["/programs", "Programs"], ["/mentors", "Mentors"]];
  document.getElementById("nav").innerHTML = '<div class="wrap"><a class="logo" href="/"><span class="m"><span>z</span></span><span>z<b>Forge</b></span></a>' +
    '<nav class="links" id="links">' + links.map(function (l) { return '<a href="' + l[0] + '" class="' + (l[1] === active ? "active" : "") + '">' + l[1] + "</a>"; }).join("") + "</nav>" +
    '<div class="right"><a class="btn btn-red btn-sm" href="/apply">Apply now</a><button class="menu-btn" aria-label="Open menu" onclick="document.getElementById(\'links\').classList.toggle(\'open\')">☰</button></div></div>';
  document.getElementById("foot").innerHTML = '<div class="wrap"><div><a class="logo" href="/" style="color:#fff"><span class="m"><span>z</span></span><span>z<b>Forge</b></span></a>' +
    '<p style="margin:12px 0 0;max-width:300px">Mentor-led training that gets you hired.</p></div>' +
    '<div class="cols"><a href="/programs">Programs</a><a href="/mentors">Mentors</a><a href="/apply">Apply</a><a href="/#faq">FAQ</a></div>' +
    '<div class="powered">Powered by <img src="zprox-logo.png" alt="zPROx"></div></div>';
  document.body.insertAdjacentHTML("beforeend", '<div class="overlay" id="overlay" onclick="if(event.target===this)closeModal()"><div class="modal" id="modal"></div></div><div class="toast" id="toast"></div>');
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModal(); });
  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0, rootMargin: "0px 0px -30px 0px" }) : null;
  // Safety net: never leave a section hidden (slow devices, print, screenshots)
  // Inside zLens heatmaps (an iframe) show everything at once; elsewhere never leave a section hidden.
  setTimeout(function () { document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); }); }, window.self !== window.top ? 0 : 2500);
  setTimeout(function () {
    document.querySelectorAll(".reveal").forEach(function (el, i) { el.style.transitionDelay = (i % 4) * 70 + "ms"; if (io) io.observe(el); else el.classList.add("in"); });
  }, 30);
}
function toast(msg) { var t = document.getElementById("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("on"); }, 2600); }
function openModal(html) { document.getElementById("modal").innerHTML = '<button class="x" aria-label="Close" onclick="closeModal()">✕</button>' + html; document.getElementById("overlay").classList.add("on"); }
function closeModal() { var o = document.getElementById("overlay"); if (o) o.classList.remove("on"); }

function progCard(p, open) {
  return '<div class="prog reveal" id="p-' + p.id + '"><span class="num">PROGRAM ' + p.num + "</span><h3>" + p.title + "</h3><p>" + p.desc + '</p><div class="pills"><span class="pill red">' + p.weeks +
    ' weeks</span><span class="pill">' + p.mode + "</span>" + p.tools.map(function (t) { return '<span class="pill">' + t + "</span>"; }).join("") + "</div>" +
    '<ul class="syllabus' + (open ? " on" : "") + '">' + p.syllabus.map(function (s, i) { return "<li><b>" + String(i + 1).padStart(2, "0") + "</b>" + s + "</li>"; }).join("") + "</ul>" +
    '<div class="foot"><div class="fee">' + inr(p.fee) + "<small>Starts " + p.start + '</small></div><div style="display:flex;gap:8px">' +
    '<button type="button" class="btn btn-ghost btn-sm" data-zlens-event="program_view_syllabus" onclick="toggleSyllabus(this)">' + (open ? "Hide syllabus" : "Syllabus") + "</button>" +
    '<a class="btn btn-red btn-sm" href="/apply?program=' + p.id + '">Apply</a></div></div></div>';
}
function toggleSyllabus(btn) {
  var ul = btn.closest(".prog").querySelector(".syllabus"), on = ul.classList.toggle("on");
  btn.textContent = on ? "Hide syllabus" : "Syllabus";
}
function mentorCard(m, i) {
  return '<div class="mentor reveal" role="button" tabindex="0" onclick="showMentor(' + i + ')" onkeydown="if(event.key===\'Enter\')showMentor(' + i + ')"><div class="av">' + m.i + "</div><h4>" + m.name +
    "</h4><small>" + m.role + '</small><span class="co">' + m.co + "</span></div>";
}
function showMentor(i) {
  var m = MENTORS[i], p = prog(m.prog);
  track("mentor_profile_view", { mentor: m.name });
  openModal('<div style="display:flex;gap:16px;align-items:center"><div class="mentor" style="padding:0;border:0;box-shadow:none"><div class="av" style="margin:0">' + m.i + '</div></div><div><h3>' + m.name +
    '</h3><div style="color:var(--muted);margin-top:4px">' + m.role + " · " + m.co + " · " + m.yrs + ' yrs</div></div></div><p style="line-height:1.6;margin:18px 0">' + m.bio +
    '</p><div class="pill red" style="display:inline-block">Teaches: ' + p.title + '</div><div style="display:flex;gap:10px;margin-top:22px;flex-wrap:wrap">' +
    '<a class="btn btn-red" href="/apply?program=' + p.id + '">Apply to this program</a><button class="btn btn-ghost" onclick="bookCall(\'' + m.name + "')\">Book a free call</button></div>");
}
function bookCall(who) {
  openModal("<h3>Book a free 15-minute call</h3><p style=\"color:var(--muted)\">" + (who ? "With " + who + ". " : "") + "We'll confirm on WhatsApp.</p>" +
    '<form id="call" class="stepf on" style="margin-top:14px"><label>Name<input name="name" required></label><label>Phone<input name="phone" required></label>' +
    '<label>Preferred time<select name="slot"><option>Today, 6–8 PM</option><option>Tomorrow, 10 AM–12 PM</option><option>Weekend</option></select></label>' +
    '<button class="btn btn-red" type="submit">Confirm call</button></form>');
  document.getElementById("call").addEventListener("submit", function (e) {
    e.preventDefault(); track("call_booked"); closeModal(); toast("Call booked. We'll confirm on WhatsApp.");
  });
}
