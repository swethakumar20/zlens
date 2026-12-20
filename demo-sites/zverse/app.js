// zVerse demo site - shared layout, course data and the AI tutor chat.
var COURSES = [
  { id: "genai", title: "Generative AI Engineering", cat: "AI", level: "Advanced", weeks: 12, price: 49999, art: "a1", short: "GenAI", rating: 4.9, learners: 3200, mentor: "Priya R.",
    desc: "Build production LLM apps: RAG, agents, evaluation and cloud deployment.",
    modules: ["LLM foundations", "Prompting and evaluation", "RAG systems", "Agents and tools", "Deploy and monitor", "Capstone project"] },
  { id: "datasci", title: "Data Science with Python", cat: "Data", level: "Beginner", weeks: 10, price: 34999, art: "a2", short: "Data", rating: 4.8, learners: 5400, mentor: "Arjun K.",
    desc: "pandas, statistics, visualisation and machine learning on real business data.",
    modules: ["Python for data", "pandas and SQL", "Statistics", "Visual storytelling", "Machine learning", "Capstone project"] },
  { id: "agentic", title: "Agentic AI & LangGraph", cat: "AI", level: "Advanced", weeks: 8, price: 39999, art: "a3", short: "Agents", rating: 4.9, learners: 1800, mentor: "Priya R.",
    desc: "Design multi-step AI agents with tools, memory and human approvals.",
    modules: ["Agent patterns", "LangGraph basics", "Tools and memory", "Human-in-the-loop", "Evaluation", "Capstone project"] },
  { id: "fullstack", title: "Full-Stack with React & FastAPI", cat: "Web", level: "Intermediate", weeks: 14, price: 44999, art: "a4", short: "Full-Stack", rating: 4.7, learners: 2700, mentor: "Nisha V.",
    desc: "Modern web apps end to end: React, Python APIs, PostgreSQL and CI/CD.",
    modules: ["Modern JavaScript", "React", "FastAPI", "PostgreSQL", "Auth and testing", "Deploy with CI/CD"] },
  { id: "prompt", title: "Prompt Engineering Essentials", cat: "AI", level: "Beginner", weeks: 4, price: 9999, art: "a5", short: "Prompts", rating: 4.6, learners: 6100, mentor: "Divya L.",
    desc: "Write, test and improve prompts for real products, with evaluation.",
    modules: ["How LLMs think", "Prompt patterns", "Evaluation", "Mini project"] },
  { id: "mlops", title: "MLOps on the Cloud", cat: "Cloud", level: "Intermediate", weeks: 8, price: 29999, art: "a6", short: "MLOps", rating: 4.7, learners: 1500, mentor: "Sanjay M.",
    desc: "Ship models reliably: pipelines, monitoring, drift and cost control.",
    modules: ["ML lifecycle", "Pipelines", "Model serving", "Monitoring and drift", "Cost control", "Capstone project"] }
];
var MENTOR_INFO = { "Priya R.": "AI Engineer · 8 yrs", "Arjun K.": "Lead Data Scientist · 9 yrs", "Nisha V.": "Full-Stack Lead · 10 yrs",
  "Divya L.": "Product Analyst · 7 yrs", "Sanjay M.": "Cloud Architect · 11 yrs" };

function inr(n) { return "₹" + Number(n).toLocaleString("en-IN"); }
function param(n) { return new URLSearchParams(location.search).get(n); }
function course(id) { return COURSES.filter(function (c) { return c.id === id; })[0]; }
function track(name, props) { if (window.zlens) window.zlens.track(name, props || {}); }

function courseCard(c) {
  return '<a class="course reveal" href="/course?id=' + c.id + '"><div class="art ' + c.art + '"><span class="lvl">' + c.level + "</span><b>" + c.short +
    '</b></div><div class="body"><h3>' + c.title + '</h3><div class="meta"><span>★ ' + c.rating + "</span><span>" + c.weeks + " weeks</span><span>" +
    (c.learners / 1000).toFixed(1) + 'k learners</span></div><div class="foot"><span class="price">' + inr(c.price) + '</span><span class="link-red">View →</span></div></div></a>';
}

// ---------- Layout ----------
function layout(active) {
  var nav = [["/", "⌂", "Home"], ["/courses", "▦", "Courses"], ["/login", "→", "Sign in"]];
  document.getElementById("side").innerHTML =
    '<a class="brand" href="/"><div class="mark">z</div><div><b>z<span>Verse</span></b><small>AI learning</small></div></a><nav>' +
    nav.map(function (n) { return '<a href="' + n[0] + '" class="' + (n[2] === active ? "active" : "") + '"><span class="ico">' + n[1] + "</span>" + n[2] + "</a>"; }).join("") + "</nav>" +
    '<div class="powered">Powered by<img src="zprox-logo.png" alt="zPROx"></div>';
  document.getElementById("top").innerHTML =
    '<button class="menu-btn" type="button" aria-label="Open menu" onclick="event.stopPropagation();document.getElementById(\'side\').classList.toggle(\'open\')">☰</button>' +
    '<form class="search" action="/courses" role="search"><span>⌕</span><input name="q" placeholder="Search courses" aria-label="Search courses"></form>' +
    '<a class="btn btn-red" href="/enroll">Enroll now</a>';
  document.querySelector(".main").addEventListener("click", function () { document.getElementById("side").classList.remove("open"); });
  document.body.insertAdjacentHTML("beforeend", tutorHTML() + '<div class="toast" id="toast"></div>');
  // Reveal cards as they scroll into view
  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0, rootMargin: "0px 0px -30px 0px" }) : null;
  // Safety net: never leave a section hidden (slow devices, print, screenshots)
  // Inside zLens heatmaps (an iframe) show everything at once; elsewhere never leave a section hidden.
  setTimeout(function () { document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); }); }, window.self !== window.top ? 0 : 2500);
  setTimeout(function () {
    document.querySelectorAll(".reveal").forEach(function (el, i) {
      el.style.transitionDelay = (i % 6) * 60 + "ms";
      if (io) io.observe(el); else el.classList.add("in");
    });
  }, 30);
}
function toast(msg) {
  var t = document.getElementById("toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("on"); }, 2600);
}
function countUp(el) {
  var to = Number(el.getAttribute("data-to")), suf = el.getAttribute("data-suffix") || "";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.innerHTML = to.toLocaleString("en-IN") + "<span>" + suf + "</span>"; return; }
  var t0 = performance.now();
  (function step(now) {
    var p = Math.min(1, (now - t0) / 1100), v = Math.round(to * (1 - Math.pow(1 - p, 3)));
    el.innerHTML = v.toLocaleString("en-IN") + "<span>" + suf + "</span>";
    if (p < 1) requestAnimationFrame(step);
  })(t0);
}

// ---------- AI tutor ----------
function tutorHTML() {
  return '<button class="tutor-fab" onclick="openTutor()" aria-label="Open AI tutor"><span class="dot">AI</span><span class="lbl">Ask the AI tutor</span></button>' +
    '<section class="chat" id="chat" aria-label="AI tutor chat"><div class="chat-head"><span class="dot">AI</span><div><b>zVerse AI Tutor</b><small>Online · replies instantly</small></div>' +
    '<button onclick="closeTutor()" aria-label="Close chat">✕</button></div><div class="msgs" id="msgs"></div><div class="quick" id="quick"></div>' +
    '<form id="chat-form" autocomplete="off"><input id="chat-input" placeholder="Ask about courses, fees, batches…" aria-label="Message the AI tutor"><button aria-label="Send">➤</button></form></section>';
}
var tutorStarted = false, wizard = {};
function openTutor(topic) {
  document.getElementById("chat").classList.add("on");
  track("ai_tutor_open");
  if (!tutorStarted) {
    tutorStarted = true;
    document.getElementById("chat-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var i = document.getElementById("chat-input"), q = i.value.trim();
      if (q) { i.value = ""; ask(q); }
    });
    var c = course(param("id"));
    bot("Hi! I'm your AI tutor. I can suggest a course, explain fees and batches, or answer questions about " + (c ? "<b>" + c.title + "</b>" : "any course") + ".",
      c && location.pathname.indexOf("course") >= 0 ? ["Tell me about this course", "Fees and EMI", "Batch timings"] : ["Suggest a course for me", "Fees and EMI", "Batch timings", "Placement support"]);
  }
  if (topic) ask(topic);
  setTimeout(function () { document.getElementById("chat-input").focus(); }, 250);
}
function closeTutor() { document.getElementById("chat").classList.remove("on"); }
function add(cls, html) {
  var m = document.getElementById("msgs"), d = document.createElement("div");
  d.className = "msg " + cls; d.innerHTML = html; m.appendChild(d); m.scrollTop = m.scrollHeight;
}
function chips(list) {
  document.getElementById("quick").innerHTML = (list || []).map(function (x) { return "<button type=\"button\">" + x + "</button>"; }).join("");
  document.querySelectorAll("#quick button").forEach(function (b) { b.onclick = function () { ask(b.textContent); }; });
}
function bot(html, next) {
  var m = document.getElementById("msgs"), t = document.createElement("div");
  t.className = "msg bot typing"; t.innerHTML = "<i></i><i></i><i></i>"; m.appendChild(t); m.scrollTop = m.scrollHeight;
  chips([]);
  setTimeout(function () { t.remove(); add("bot", html); chips(next); }, 650);
}
function ask(q) {
  add("me", q.replace(/</g, "&lt;"));
  track("ai_tutor_question");
  var t = q.toLowerCase(), c = COURSES.filter(function (x) { return t.indexOf(x.short.toLowerCase()) >= 0 || t.indexOf(x.title.toLowerCase()) >= 0; })[0]
    || (t.indexOf("this course") >= 0 ? course(param("id")) : null);

  // Guided course finder: interest -> level -> recommendation
  if (/suggest|recommend|which course|help me choose|confused/.test(t)) { wizard = { step: "interest" }; return bot("Happy to help. What interests you most?", ["AI", "Data", "Web development", "Cloud"]); }
  if (wizard.step === "interest" && /^(ai|data|web development|cloud)$/.test(t)) {
    wizard = { step: "level", cat: { "ai": "AI", "data": "Data", "web development": "Web", "cloud": "Cloud" }[t] };
    return bot("Great choice. What's your experience level?", ["Beginner", "Some experience", "Advanced"]);
  }
  if (wizard.step === "level" && /beginner|some experience|advanced/.test(t)) {
    var lvl = t.indexOf("beginner") >= 0 ? "Beginner" : t.indexOf("advanced") >= 0 ? "Advanced" : "Intermediate";
    var pool = COURSES.filter(function (x) { return x.cat === wizard.cat; });
    var pick = pool.filter(function (x) { return x.level === lvl; })[0] || pool[0];
    wizard = {};
    track("ai_tutor_recommendation", { course: pick.id });
    return bot("I'd recommend <b>" + pick.title + "</b>." + '<a class="card-mini" href="/course?id=' + pick.id + '">' + pick.weeks + " weeks · " + inr(pick.price) +
      " · ★ " + pick.rating + "<br>View course →</a>", ["Fees and EMI", "Batch timings", "Start again"]);
  }
  if (/start again|restart/.test(t)) { wizard = {}; return bot("Sure, what would you like to know?", ["Suggest a course for me", "Fees and EMI", "Batch timings"]); }
  if (/fee|price|cost|emi|pay/.test(t)) {
    return bot(c ? "<b>" + c.title + "</b> costs " + inr(c.price) + ". EMI starts at " + inr(Math.round(c.price / 10)) + "/month for 10 months, with no extra cost."
      : "Fees range from " + inr(9999) + " to " + inr(49999) + ". Every course has no-cost EMI for up to 10 months.", ["Suggest a course for me", "Batch timings", "Enroll"]);
  }
  if (/batch|timing|schedule|weekend|evening|start/.test(t)) {
    return bot("Next batches start on <b>5 January 2027</b>: weekday evenings (7–9 PM) or weekends (10 AM–1 PM). All sessions are recorded.", ["Enroll", "Fees and EMI"]);
  }
  if (/placement|job|career|hire|interview/.test(t)) {
    return bot("Every course includes resume reviews, mock interviews and referrals to our hiring partners.", ["Suggest a course for me", "Enroll"]);
  }
  if (/certificate|certif/.test(t)) { return bot("Yes. You get a verified certificate when you finish all modules and the capstone project.", ["Fees and EMI", "Enroll"]); }
  if (/^enroll|join|register|sign up/.test(t)) { return bot('Great! <a href="/enroll' + (c ? "?course=" + c.id : "") + '">Open the enrollment form →</a> It takes under a minute.', ["Fees and EMI"]); }
  if (c) {
    return bot("<b>" + c.title + "</b>: " + c.desc + "<br>" + c.weeks + " weeks · " + c.level + " · mentor " + c.mentor + '. <a href="/course?id=' + c.id + '">See syllabus →</a>',
      ["Fees and EMI", "Batch timings", "Enroll"]);
  }
  if (/^(hi|hello|hey)/.test(t)) return bot("Hello! How can I help you today?", ["Suggest a course for me", "Fees and EMI", "Batch timings"]);
  return bot("I can help with courses, fees, batches, certificates and placements. Try one of these:", ["Suggest a course for me", "Fees and EMI", "Batch timings", "Placement support"]);
}
