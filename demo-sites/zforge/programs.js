// programs.js - "View syllabus" opens the syllabus inside the program card.
// The button also has data-zlens-event="program_view_syllabus", so zLens counts every click.
var SYLLABUS = [
  "Weeks 1-4: Foundations and tools",
  "Weeks 5-8: Guided projects with mentor reviews",
  "Weeks 9-12: Advanced topics and a team project",
  "Final weeks: Capstone, mock interviews and certificate"
];
document.querySelectorAll(".prog button[data-zlens-event]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    var card = btn.closest(".prog");
    var box = card.querySelector(".syl");
    if (!box) {
      box = document.createElement("div");
      box.className = "syl";
      box.innerHTML = "<ul>" + SYLLABUS.map(function (s) { return "<li>" + s + "</li>"; }).join("") + "</ul>" +
        '<a class="btn btn-red" href="apply.html">Apply for this program</a>';
      card.insertBefore(box, btn);
    } else {
      box.hidden = !box.hidden;
    }
    btn.textContent = box.hidden ? "View syllabus" : "Hide syllabus";
  });
});
