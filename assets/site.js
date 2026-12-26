(function () {
  "use strict";
  var menu = document.getElementById("menu"), nav = document.getElementById("nav");
  menu.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    menu.setAttribute("aria-expanded", String(open));
  });

  // 今のページがあるまとまりだけを開く。目次が長いとき、開いているページが見える位置まで目次だけを動かす
  window.showCurrentInNav = function () {
    var cur = nav.querySelector("[aria-current]");
    if (!cur) return;
    nav.querySelectorAll("details").forEach(function (d) { d.open = d.contains(cur); });
    var c = cur.getBoundingClientRect(), n = nav.getBoundingClientRect();
    if (c.top < n.top || c.bottom > n.bottom) nav.scrollTop += c.top - n.top - n.height / 2;
  };
  window.showCurrentInNav();

  // 日本語は単語の区切りがないので、文字の並びがそのまま含まれるかで探す。
  // 全角と半角、大文字と小文字の違いは無視する。空白で区切ると、すべてを含むページを探す。
  var norm = function (s) { return s.normalize("NFKC").toLowerCase(); };
  var pages = (window.SEARCH_INDEX || []).map(function (p) {
    return { p: p, name: norm(p.t), alias: " " + norm(p.k) + " ", title: norm(p.t + " " + p.k), body: norm(p.b), text: p.b.normalize("NFKC") };
  });
  var input = document.getElementById("q"), box = document.getElementById("results");

  function add(parent, tag, text, cls) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = text;
    parent.appendChild(el);
    return el;
  }

  function search() {
    var words = norm(input.value).split(/\s+/).filter(Boolean);
    box.textContent = "";
    box.hidden = words.length === 0;
    if (!words.length) return;
    var hits = pages.map(function (x) {
      var score = 0;
      for (var i = 0; i < words.length; i++) {
        var inTitle = x.title.indexOf(words[i]) >= 0;
        var count = x.body.split(words[i]).length - 1;
        if (!inTitle && !count) return null;
        score += (inTitle ? 100 : 0) + Math.min(count, 20);
      }
      // 探した言葉と同じ名前のページを先に出す。次が、別名が同じページ
      var whole = words.join(" ");
      if (x.name === whole) score += 1000;
      else if (x.alias.indexOf(" " + whole + " ") >= 0) score += 500;
      return { x: x, score: score };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });
    add(box, "p", hits.length ? hits.length + "件" : "見つかりませんでした。言葉を短くして試してください。", "count");
    hits.slice(0, 20).forEach(function (h) {
      var a = document.createElement("a");
      a.href = h.x.p.u;
      add(a, "strong", h.x.p.t);
      var at = Math.max(0, h.x.body.indexOf(words[0]));
      var from = Math.max(0, at - 24);
      var line = add(a, "span", (from ? "…" : "") + h.x.text.slice(from, at));
      if (h.x.body.indexOf(words[0]) >= 0) {
        add(line, "mark", h.x.text.slice(at, at + words[0].length));
        line.appendChild(document.createTextNode(h.x.text.slice(at + words[0].length, at + 60) + "…"));
      } else {
        line.textContent = h.x.text.slice(0, 80) + "…";
      }
      box.appendChild(a);
    });
  }
  input.addEventListener("input", search);
  input.addEventListener("focus", search);
  input.addEventListener("keydown", function (e) {
    if (e.isComposing) return; // 日本語の変換を確定する Enter では移動しない
    if (e.key === "Escape") { box.hidden = true; }
    if (e.key === "Enter") { var a = box.querySelector("a"); if (a) location.href = a.href; }
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest(".search")) box.hidden = true;
  });
})();

// トップページの体験。仕様は2〜12人だが、12人だけ断られる不具合をわざと入れてある
(function () {
  "use strict";
  var form = document.getElementById("trial-form");
  if (!form) return;
  var input = document.getElementById("trial-n"), say = document.getElementById("trial-say"), more = document.getElementById("trial-more");
  var tried = {}, count = 0, found = false;

  function shape(parent, name, attrs) {
    var el = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return parent.appendChild(el);
  }
  function mark(n, ok, bug) {
    form.parentNode.querySelectorAll(".marks").forEach(function (g) {
      var r = +g.dataset.r, x = g.dataset.step * (n + 0.5), y = r * 2.5, d = r * 0.65;
      var m = shape(g, "g", { "class": "mark" + (ok ? " ok" : "") + (bug ? " bug" : "") });
      shape(m, "circle", { cx: x, cy: y, r: r, style: "stroke-width:" + r / 3.5 });
      if (!ok) shape(m, "path", { d: "M" + (x - d) + " " + (y - d) + "l" + 2 * d + " " + 2 * d + "m0 " + -2 * d + "l" + -2 * d + " " + 2 * d, style: "stroke-width:" + r / 3 });
    });
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var n = Number(input.value), ok = n >= 2 && n < 12, bug = n === 12, head = document.createElement("b"), rest;
    if (!tried[n]) { tried[n] = true; count++; if (n <= 14) mark(n, ok, bug); }
    if (bug) {
      head.textContent = "12人は、断られました。不具合を見つけました（" + count + "回目）";
      rest = "仕様では12人まで予約できます。範囲の端を狙うこの方法を、境界値分析と呼びます。";
    } else {
      head.textContent = n + "人は、" + (ok ? "予約できました" : "断られました");
      rest = "仕様どおりです。" + (found ? "" : count >= 4 ? "ヒント：範囲の端の人数を試してみましょう。" : "ほかの人数も試してみましょう。");
    }
    found = found || bug;
    say.classList.toggle("hit", bug);
    say.textContent = "";
    say.append(head, document.createElement("br"), rest);
    if (bug) say.append(more.content.cloneNode(true));
    input.select();
  });
})();
