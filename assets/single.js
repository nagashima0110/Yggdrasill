// 1ファイル版だけで使う。URL の # の後ろを見て、表示するページを切り替える。
(function () {
  "use strict";
  var pages = document.querySelectorAll(".page"), tocs = document.querySelectorAll(".tocs .toc");
  function show() {
    var hash = decodeURIComponent(location.hash.slice(1)), slug = hash.split("--")[0];
    if (hash === "main") return;
    var page = document.getElementById(slug);
    if (!page || !page.classList.contains("page")) { slug = "index"; page = document.getElementById(slug); }
    pages.forEach(function (p) { p.hidden = p !== page; });
    tocs.forEach(function (t) { t.hidden = t.dataset.for !== slug; });
    document.querySelectorAll(".side a").forEach(function (a) {
      if (a.getAttribute("href") === "#" + slug) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    window.showCurrentInNav();
    document.title = page.dataset.title;
    document.getElementById("results").hidden = true;
    document.getElementById("nav").classList.remove("open");
    document.getElementById("menu").setAttribute("aria-expanded", "false");
    var target = hash.indexOf("--") > 0 && document.getElementById(hash);
    if (target) target.scrollIntoView(); else window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", show);
  show();
})();
