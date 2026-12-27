// 技法のページの「操作して試す」。原稿の {{体験: ページのファイル名}} の場所で動く。
// 前半が共通の部品、後半の TRIALS がページごとの中身。中身の例は、そのページの例題に合わせてある。
(function () {
  "use strict";

  function el(parent, tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return parent.appendChild(e);
  }

  function kit(root) {
    const t = { root, count: 0 };
    let sayBox = null, winBox = null;

    t.p = (text) => el(root, "p", "try-task", text);

    // 結果の表示。kind は "bug"（仕様と違う）か "ok"（新しく分かった）
    t.say = (head, rest, kind) => {
      if (!sayBox) { sayBox = el(root, "p", "try-say"); sayBox.setAttribute("role", "status"); }
      sayBox.className = "try-say" + (kind ? " " + kind : "");
      sayBox.textContent = "";
      el(sayBox, "b", "", head);
      if (rest) sayBox.append(document.createElement("br"), rest);
    };
    const winPlace = () => { winBox = el(root, "p", "try-win"); winBox.setAttribute("role", "status"); };
    t.win = (text) => {
      winBox.textContent = typeof text === "function" ? text() : text;
      root.classList.add("done");
    };

    // 欄の書き方：[名前, 見出し, 選択肢の配列] か [名前, 見出し, {num:[最小,最大], v:初めの値}] か [名前, 見出し, {text:true}]
    t.form = (fields, label, run) => {
      const form = el(root, "form", "try-form"), inputs = {};
      fields.forEach(([key, name, kind]) => {
        const box = el(form, "label", "", name);
        let i;
        if (Array.isArray(kind)) {
          i = el(box, "select");
          kind.forEach((o) => el(i, "option", "", o));
        } else {
          i = el(box, "input");
          i.type = kind.num ? "number" : "text";
          i.autocomplete = "off";
          if (kind.num) { [i.min, i.max] = kind.num; i.required = true; i.inputMode = "numeric"; }
          if (kind.v !== undefined) i.value = kind.v;
        }
        inputs[key] = i;
      });
      el(form, "button", "", label);
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const v = {};
        Object.keys(inputs).forEach((k) => { v[k] = inputs[k].type === "number" ? Number(inputs[k].value) : inputs[k].value; });
        t.count++;
        run(v);
      });
      return inputs;
    };

    t.buttons = (list) => {
      const box = el(root, "div", "try-buttons");
      return list.map(([label, run]) => {
        const b = el(box, "button", "", label);
        b.type = "button";
        b.addEventListener("click", () => { t.count++; run(b); });
        return b;
      });
    };

    // 今の様子。labels の順に値を渡す
    t.view = (labels) => {
      const dl = el(root, "dl", "try-view");
      const cells = labels.map((l) => { const d = el(dl, "div"); el(d, "dt", "", l); return el(d, "dd", "", "－"); });
      return (values) => values.forEach((v, i) => { cells[i].textContent = v; });
    };

    // 達成すること。全部そろうと win を出す
    t.goals = (title, labels, win) => {
      const head = el(root, "p", "try-goal-title"), ul = el(root, "ul", "try-goals"), got = new Set();
      const show = () => { head.textContent = title + "（" + got.size + " / " + labels.length + "）"; };
      const items = labels.map((l) => el(ul, "li", "", l));
      show();
      winPlace();
      return {
        has: (i) => got.has(i),
        size: () => got.size,
        hit: (i) => {
          if (i < 0 || got.has(i)) return false;
          got.add(i);
          items[i].classList.add("got");
          show();
          if (got.size === labels.length) t.win(win);
          return true;
        }
      };
    };

    // 試した記録の表。bad に列の番号を入れると、そのマスを赤くする
    t.log = (heads) => {
      const wrap = el(root, "div", "table"), table = el(wrap, "table"), hr = el(el(table, "thead"), "tr"), body = el(table, "tbody");
      wrap.hidden = true;
      heads.forEach((h) => { el(hr, "th", "", h).scope = "col"; });
      return (cells, bad) => {
        wrap.hidden = false;
        const tr = el(body, "tr");
        cells.forEach((c, i) => el(tr, "td", (bad || []).includes(i) ? "bad" : "", c));
      };
    };

    t.code = (lines) => {
      const pre = el(root, "pre", "try-code"), rows = lines.map((l) => el(pre, "span", "", l));
      return (hits) => rows.forEach((r, i) => r.classList.toggle("hit", hits.includes(i)));
    };

    // 仕様と、誤りを1つずつ入れたプログラムを並べ、同じ値で比べる
    t.variants = (fields, spec, programs, cells, win) => {
      t.form(fields, "全部の画面で試す", (v) => {
        const want = spec(v), got = programs.map(([, f]) => f(v)), bad = [], fresh = [];
        got.forEach((g, i) => { if (g !== want) { bad.push(i); if (goals.hit(i)) fresh.push(programs[i][0]); } });
        log([...cells(v), want, ...got], bad.map((i) => cells(v).length + 1 + i));
        if (fresh.length) t.say(fresh.join("と") + "の誤りを見つけました", "仕様の答えは「" + want + "」です。" + programs.filter((p) => fresh.includes(p[0])).map((p) => p[0] + "は、" + p[2]).join("") , "bug");
        else if (bad.length) t.say("もう見つけた誤りです", "違う値を試してみましょう。");
        else t.say("どれも仕様どおりに見えます", "この値では、誤りが表に出ません。");
      });
      t.say("値を入れて、試してください");
      const goals = t.goals("見つけた誤り", programs.map((p) => p[0]), win);
      const log = t.log([...fields.map((f) => f[1]), "仕様の答え", ...programs.map((p) => p[0])]);
    };

    // 1つずつ、合うまとまりを選ぶ。正解が2つ以上あるときは配列にする
    t.sort = (items, buckets, win) => {
      const ul = el(root, "ul", "try-sort"), done = new Set(), head = el(root, "p", "try-goal-title");
      const show = () => { head.textContent = "決まったもの（" + done.size + " / " + items.length + "）"; };
      items.forEach(([text, answer, why], n) => {
        const li = el(ul, "li"), label = el(li, "label", "", text), s = el(label, "select"), note = el(li, "p", "try-note");
        note.setAttribute("role", "status");
        el(s, "option", "", "選んでください").value = "";
        buckets.forEach((b, i) => { el(s, "option", "", b).value = i; });
        s.addEventListener("change", () => {
          if (s.value === "") return;
          t.count++;
          const ok = [].concat(answer).includes(Number(s.value));
          li.className = ok ? "ok" : "ng";
          note.textContent = ok ? "○ " + why : "× ほかのまとまりも考えてみましょう。";
          if (ok) done.add(n); else done.delete(n);
          show();
          if (done.size === items.length) t.win(win);
        });
      });
      show();
      winPlace();
    };

    // 文の中の言葉を押す。[言葉, 理由, 目標の番号（外れは -1）]
    t.words = (tokens, onPick) => {
      const p = el(root, "p", "try-words");
      tokens.forEach((k) => {
        if (typeof k === "string") return p.append(k);
        const b = el(p, "button", "", k[0]);
        b.type = "button";
        b.addEventListener("click", () => { t.count++; b.className = k[2] >= 0 ? "ok" : "ng"; onPick(k); });
      });
    };
    return t;
  }

  const yen = (n) => n.toLocaleString("ja-JP") + "円";
  const YN = ["はい", "いいえ"];

  const TRIALS = {
    "technique-map": (t) => {
      t.p("いまの計画には、同値分割、デシジョンテーブル、状態遷移テストが入っています。地図の空いている所を見て、技法を2つだけ足してください。");
      const list = [["エラー推測", 0, 0], ["タイミングテスト", 2, 0], ["ペアワイズ法", 1, 1], ["ブランチカバレッジ", 0, 1], ["探索的テスト", 3, 0], ["同時実行のテスト", 3, 1]];
      const rows = ["1つの機能", "論理の関係", "状態と順番", "並行"], put = new Set();
      const base = [["同値分割", 0, 1], ["デシジョンテーブル", 1, 1], ["状態遷移テスト", 2, 1]];
      const buttons = t.buttons(list.map(([name], i) => [name, (b) => {
        if (put.has(i)) put.delete(i);
        else if (put.size === 2) return t.say("足せるのは2つまでです", "どれかをもう一度押すと、外せます。");
        else put.add(i);
        b.setAttribute("aria-pressed", String(put.has(i)));
        draw();
      }]));
      buttons.forEach((b) => b.setAttribute("aria-pressed", "false"));
      t.say("技法を選んで、地図に置いてください");
      const set = t.view(rows.map((r) => r));
      const goals = t.goals("埋めたい偏り", ["「狙い撃ち」が1つ以上ある", "4つの行の全部に、技法がある"], "偏りがなくなりました。探索的テストと同時実行のテストは、どちらも「並行」の行を埋めます。狙い撃ちも要るので、探索的テストを入れるか、ほかの狙い撃ちと組み合わせます。");
      function draw() {
        const all = base.concat([...put].map((i) => list[i]));
        set(rows.map((_, r) => ["狙い撃ち", "網羅"].map((c, k) => c + "：" + (all.filter((a) => a[1] === r && a[2] === k).map((a) => a[0]).join("、") || "なし")).join(" ／ ")));
        if (!put.size) return;
        const aim = all.some((a) => a[2] === 0), full = rows.every((_, r) => all.some((a) => a[1] === r));
        t.say(aim && full ? "両方の偏りを埋めました" : "まだ空いている所があります", (aim ? "" : "狙い撃ちの技法がありません。") + (full ? "" : "「並行」の行が空いています。2人が同時に使う場面を、だれも確かめません。"), aim && full ? "ok" : "");
        if (aim && full) { goals.hit(0); goals.hit(1); }
      }
      draw();
    },

    "equivalence-partitioning": (t) => {
      t.p("仕様は「2人以上12人以下なら予約できる」。3つのグループを、できるだけ少ない回数で全部確かめてください。");
      const names = ["1人以下（無効）", "2〜12人（有効）", "13人以上（無効）"];
      t.form([["n", "利用人数", { num: [0, 99] }]], "予約する", ({ n }) => {
        const g = n < 2 ? 0 : n <= 12 ? 1 : 2, r = g === 1 ? "予約できました" : "断られました";
        log([n + "人", r, names[g]]);
        if (goals.hit(g)) t.say(n + "人は、" + r, "「" + names[g] + "」のグループを確かめました。", "ok");
        else t.say(n + "人は、" + r, "このグループは、もう確かめています。同じ扱いの値を増やしても、新しいことは分かりません。");
      });
      t.say("人数を入れて、予約してみてください");
      const goals = t.goals("確かめたグループ", names, () => t.count + "回で全部のグループを確かめました。" + (t.count > 3 ? "グループごとに1つずつ選べば、3回で済みます。" : "いちばん少ない回数です。") + "境目の1、2、12、13は、境界値分析で足します。");
      const log = t.log(["人数", "結果", "グループ"]);
    },

    "boundary-value-analysis": (t) => {
      const f = (a, b) => ({ n }) => (a(n) && b(n) ? "予約できる" : "断る");
      t.p("仕様は「2人以上12人以下なら予約できる」。A〜Dの4つの画面には、誤りが1つずつあります。4回で全部見つけられるでしょうか。");
      t.variants([["n", "利用人数", { num: [0, 99] }]], f((n) => n >= 2, (n) => n <= 12), [
        ["画面A", f((n) => n > 2, (n) => n <= 12), "「2以上」を「2より大きい」と書いています。"],
        ["画面B", f((n) => n >= 1, (n) => n <= 12), "下の端が1人になっています。"],
        ["画面C", f((n) => n >= 2, (n) => n < 12), "「12以下」を「12より小さい」と書いています。"],
        ["画面D", f((n) => n >= 2, (n) => n <= 13), "上の端が13人になっています。"]
      ], ({ n }) => [n], () => t.count + "回で4つの誤りを見つけました。見つかるのは1、2、12、13だけです。6人や20人を何回試しても、この4つは見つかりません。");
    },

    "business-flow-testing": (t) => {
      const places = ["予約の一覧", "月末の集計", "請求データ", "経理の取り込み結果"];
      const flows = { "月をまたぐ利用がある月": [3, 2, 2, 2], "部署の番号が変わった月": [3, 3, 3, 2] };
      t.p("予約は3件、合計9,000円です。2つの月で、請求が1件足りないと言われました。受け渡しの場所を調べ、最初に数が変わる所を、それぞれ見つけてください。");
      const seen = {};
      t.form([["f", "調べる月", Object.keys(flows)], ["p", "見る場所", places]], "件数と合計を数える", ({ f, p }) => {
        const i = places.indexOf(p), d = flows[f], first = d.findIndex((x) => x < 3), k = Object.keys(flows).indexOf(f);
        (seen[f] = seen[f] || new Set()).add(i);
        log([f, p, d[i] + "件", yen(d[i] * 3000)], d[i] < 3 ? [2, 3] : []);
        if (seen[f].has(first) && seen[f].has(first - 1) && goals.hit(k)) t.say("「" + places[first - 1] + "」までは3件、「" + places[first] + "」で2件になっています", k ? "番号の形が、経理のシステムと合っていないようです。" : "6月30日の夜から7月1日にかけての利用が、どちらの月にも入っていないようです。", "bug");
        else t.say(p + "は、" + d[i] + "件です", d[i] < 3 ? "ここでは、もう減っています。1つ前の場所はどうでしょうか。" : "ここまでは合っています。次の場所を見てみましょう。");
      });
      t.say("月と場所を選んで、数えてください");
      const goals = t.goals("見つけた場所", Object.keys(flows), "どちらも、最後の請求額だけを見れば「1件足りない」です。受け渡しのたびに数えると、原因の場所が違うと分かります。");
      const log = t.log(["月", "場所", "件数", "合計"]);
    },

    "cause-effect-graph": (t) => {
      t.p("仕様は「会員で、かつ平日なら割引。または、招待券があれば割引」。それぞれの線が働いていることを確かめる6つの組み合わせを、少ない件数で全部そろえてください。");
      const TF = ["T（真）", "F（偽）"];
      t.form([["m", "会員", TF], ["w", "平日", TF], ["c", "招待券", TF]], "表に1列足す", (v) => {
        const m = v.m === TF[0], w = v.w === TF[0], c = v.c === TF[0], mid = m && w, r = mid || c, s = (x) => (x ? "T" : "F");
        const now = [[m && w, 0], [!m && w, 1], [m && !w, 2], [mid && !c, 3], [!mid && c, 4], [!mid && !c, 5]].filter((x) => x[0]).map((x) => x[1]);
        log([t.count, s(m), s(w), s(c), s(mid), s(r)]);
        const fresh = now.filter((i) => goals.hit(i)).length;
        if (mid && c) t.say("割引になりました。ただし、理由が2つ重なっています", "「会員の割引」と「招待券」のどちらが効いたのか、結果からは分かりません。");
        else if (!m && !w && !c) t.say("割引になりません", "会員と平日が両方とも偽なので、どちらの線が効いたのかは分かりません。");
        else t.say("会員の割引は" + s(mid) + "、割引は" + s(r) + "です", fresh ? "新しく" + fresh + "つの組み合わせを確かめました。" : "新しく確かめたことはありません。", fresh ? "ok" : "");
      });
      t.say("原因の真と偽を選んでください");
      const goals = t.goals("確かめる組み合わせ", ["会員T、平日T → 会員の割引T", "会員F、平日T → 会員の割引F", "会員T、平日F → 会員の割引F", "会員の割引T、招待券F → 割引T", "会員の割引F、招待券T → 割引T", "会員の割引F、招待券F → 割引F"], () => t.count + "件で全部そろいました。" + (t.count > 4 ? "例題1の表のとおり、4件でもそろえられます。" : "全部の8通りを試さなくても、どの線も確かめられます。"));
      const log = t.log(["番号", "会員", "平日", "招待券", "会員の割引", "割引"]);
    },

    "decision-table-testing": (t) => {
      t.p("仕様は「役員会議室は役員だけが予約できる。権限の判定を先に行う」。この画面には、仕様と違う結果になる組み合わせが1つあります。8通りの表を埋めて見つけてください。");
      const tried = new Set();
      t.form([["a", "役員会議室か", YN], ["b", "利用者は役員か", YN], ["c", "空いているか", YN]], "予約する", ({ a, b, c }) => {
        const room = a === "はい", boss = b === "はい", free = c === "はい";
        const want = room && !boss ? "「権限がありません」" : free ? "予約できる" : "「空いていません」";
        const got = !free ? "「空いていません」" : want, no = (room ? 0 : 4) + (boss ? 0 : 2) + (free ? 0 : 1) + 1;
        if (tried.has(no)) return t.say("番号" + no + "は、もう試しました", "違う組み合わせを選んでください。");
        tried.add(no);
        log([no, a, b, c, want, got], want !== got ? [5] : []);
        if (want !== got) { t.say("番号" + no + "で、仕様と違う結果になりました", "先に空きを調べているので、権限のない人に「空いていません」と出ます。番号3だけを試して「権限は確かめた」と考えると、見逃します。", "bug"); goals.hit(0); }
        else t.say("番号" + no + "は、仕様どおりです", tried.size < 8 ? "あと" + (8 - tried.size) + "通りあります。" : "", "ok");
        if (tried.size === 8) goals.hit(1);
      });
      t.say("3つの条件を選んで、予約してください");
      const goals = t.goals("すること", ["仕様と違う組み合わせを見つける", "8通りを全部試す"], "抜けも重なりもなく、8通りを試しました。表があると、どこまで試したかがひと目で分かります。");
      const log = t.log(["番号", "役員会議室", "役員", "空き", "仕様の答え", "実際の結果"]);
    },

    "function-list-testing": (t) => {
      t.p("予約の一覧には3件入っています。6つの機能を1つずつ動かし、単独で正しく動くかを確かめてください。1つだけ、正しく動かない機能があります。");
      let n = 3, people = 4, clock = "9:40";
      const act = (i, f) => () => { const [h, r, k] = f(); set([n + "件", people + "人", clock]); t.say(h, r, k || "ok"); goals.hit(i); };
      t.buttons([
        ["登録する", act(0, () => { n++; return ["1件登録されました", "一覧は" + n + "件になりました。"]; })],
        ["一覧を開く", act(1, () => [n + "件が表示されました", "件数は合っています。"])],
        ["人数を変える", act(2, () => { people = people === 4 ? 6 : 4; return ["人数が" + people + "人に変わりました", "開き直しても、同じ人数です。"]; })],
        ["取り消す", act(3, () => { if (!n) return ["取り消す予約がありません", "先に登録してください。"]; n--; return ["1件取り消されました", "一覧は" + n + "件になりました。"]; })],
        ["CSVで保存する", act(4, () => ["CSVには" + Math.max(0, n - 1) + "件しか入っていません", "一覧は" + n + "件です。最後の1件が抜けています。", n ? "bug" : ""])],
        ["時計を10分進める", act(5, () => { clock = "9:50"; return ["「10分後に始まります」と知らせが届きました", "人が押さなくても動く機能です。一覧に書き忘れやすいので注意します。"]; })]
      ]);
      t.say("機能を1つ選んで、動かしてください");
      const set = t.view(["予約の件数", "選んだ予約の人数", "今の時刻（10:00に開始）"]);
      set([n + "件", people + "人", clock]);
      const goals = t.goals("単独で確かめた機能", ["F1 登録", "F2 一覧", "F3 変更", "F4 取り消し", "F5 CSVで保存", "F6 10分前の知らせ"], "6つを全部確かめました。CSVの誤りを先に見つけておけば、後で組み合わせて試したときに、原因で迷いません。");
    },

    "functional-diagram": (t) => {
      t.p("備品の貸し出し機を動かして、表のP1〜P8を全部通ってください。返却と延長は、借りている間しかできません。");
      let lent = false;
      const c = {};
      const names = ["P1 借りる", "P2 無効な社員証", "P3 在庫がない", "P4 期限の前に返す", "P5 期限の後に返す", "P6 延長できる", "P7 予約があり、延長できない", "P8 期限の後で、延長できない"];
      const move = (i, out, next) => { lent = next; set([lent ? "貸し出し中" : "待機"]); const fresh = goals.hit(i); t.say(out, names[i] + "を通りました。次の状態は「" + (lent ? "貸し出し中" : "待機") + "」です。" + (fresh ? "" : "（2回目）"), fresh ? "ok" : ""); };
      t.form([["op", "操作", ["社員証をかざす", "返す", "延長する"]], ["card", "社員証", ["有効", "無効"]], ["stock", "在庫", ["ある", "ない"]], ["due", "返す期限", ["前", "過ぎた"]], ["next", "次の人の予約", ["ない", "ある"]]], "操作する", (v) => {
        if (v.op === "社員証をかざす") {
          if (lent) return t.say("今は貸し出し中です", "かざす操作は、「待機」のときに試します。");
          if (v.card === "無効") return move(1, "「使えない社員証です」", false);
          return v.stock === "ない" ? move(2, "「在庫がありません」", false) : move(0, "備品が出てきました", true);
        }
        if (!lent) return t.say("まだ何も借りていません", "先に、有効な社員証と在庫のある状態で借りてください。この準備を忘れやすいのが、この技法で気づける点です。");
        if (v.op === "返す") return v.due === "前" ? move(3, "お礼が表示されました", false) : move(4, "受け取った後、注意が表示されました", false);
        if (v.due === "過ぎた") return move(7, "延長を断られました", true);
        return v.next === "ある" ? move(6, "延長を断られました", true) : move(5, "期限が延びました", true);
      });
      t.say("条件を選んで、操作してください");
      const set = t.view(["今の状態"]);
      set(["待機"]);
      const goals = t.goals("通った列", names, () => t.count + "回の操作で、8つの列を全部通りました。「返す」と「延長する」の前には、必ずP1が要りました。");
    },

    "negative-testing": (t) => {
      t.p("人数の欄（2〜12人の整数）に、間違った値を入れてください。6種類の「うまくいかない」入力のうち、3種類で困ったことが起きます。");
      const kinds = ["範囲の外", "空欄", "数ではない文字", "小数", "全角の数字", "とても大きい数（10桁以上）"];
      t.form([["s", "利用人数", { text: true }]], "予約する", ({ s }) => {
        const x = s.trim(), n = Number(x), show = s === "" ? "（空欄）" : "「" + s + "」";
        let k = -1, out = "予約できました", why = "正しい値です。間違った値も試してみましょう。", bug = false;
        if (x === "") [k, out, why] = [1, "「人数を入力してください」", "分かりやすい断り方です。"];
        else if (/^[０-９]+$/.test(x)) [k, out, why, bug] = [4, "画面が真っ白になりました", "受け付けるか、半角で入れるように伝えるべきです。", true];
        else if (/^\d+\.\d+$/.test(x)) [k, out, why, bug] = [3, x + "人で予約できました", "人数に小数はありません。整数で入れるように伝えるべきです。", true];
        else if (/^\d{10,}$/.test(x)) [k, out, why, bug] = [5, "「SQL Error: integer out of range」", "中の作りが見えています。範囲の外と同じ言葉で断るべきです。", true];
        else if (!/^[-−]?\d+$/.test(x)) [k, out, why] = [2, "「数字で入力してください」", "何をすればよいかが分かります。"];
        else if (!(n >= 2 && n <= 12)) [k, out, why] = [0, "「人数は2〜12人で入力してください」", "何が、なぜ、どうすれば、が分かります。"];
        log([show, k < 0 ? "正しい値" : kinds[k], out], bug ? [2] : []);
        t.say(show + " → " + out, why, bug ? "bug" : k >= 0 ? "ok" : "");
        goals.hit(k);
      });
      t.say("値を入れて、予約してみてください");
      const goals = t.goals("試した種類", kinds, "6種類を全部試しました。仕様に書いてあるのは「範囲の外」だけでも、困ったことはほかの種類で起きています。");
      const log = t.log(["入れた値", "種類", "結果"]);
    },

    "special-value-analysis": (t) => {
      t.p("会員の有効期限を1年延ばす画面です。8つの日付のうち、特別な扱いが要るものが4つあります。ふつうの日付を避けて、4つを狙い撃ちしてください。");
      const d = {
        "2027年6月15日": null, "2027年10月8日": null, "2027年11月20日": null, "2028年3月3日": null,
        "9999年12月31日": [0, "計算できず、画面が止まりました", "「期限なし」の印に使われている値です。翌日や翌年を計算できません。"],
        "（空欄）": [1, "「期限：undefined」と表示されました", "期限を入れ忘れた、古いデータです。どう扱うかが決まっていません。"],
        "2028年2月29日": [2, "2029年3月1日になりました", "2029年に2月29日はありません。2月28日と3月1日のどちらが正しいかは、仕様に書かれていないので質問します。"],
        "2020年1月31日": [3, "2021年1月31日になりました", "もう切れている会員です。延ばしても切れたままで、更新の案内が何度も届きます。"]
      };
      const order = ["2027年6月15日", "9999年12月31日", "2027年10月8日", "2028年2月29日", "2027年11月20日", "（空欄）", "2020年1月31日", "2028年3月3日"];
      let normal = 0;
      t.form([["d", "今の期限", order]], "1年延ばす", (v) => {
        const r = d[v.d];
        if (!r) { normal++; return t.say("正しく1年延びました", "ふつうの日付です。ほかのふつうの日付も、同じ結果になります。"); }
        t.say(r[1], r[2], "bug");
        goals.hit(r[0]);
      });
      t.say("日付を選んで、延ばしてみてください");
      const goals = t.goals("見つけた特別な値", ["印として使われている値", "値がない", "4年に1度の日", "もう過ぎている日"], () => "4つの特別な値を見つけました。" + (normal ? "ふつうの日付は" + normal + "回試しました。" : "ふつうの日付を1つも使いませんでした。") + "どれも、境目を調べるだけでは出てこない値です。");
    },

    "state-transition-testing": (t) => {
      const S = ["仮予約", "確定", "取り消し済み"], names = [];
      S.forEach((s) => ["承認する", "取り消す"].forEach((o) => names.push(s + "のときに、" + o)));
      t.p("予約の状態を変えながら、状態と操作の6つの組み合わせを全部試してください。変わってはいけないのに、変わってしまう所が1つあります。");
      let s = 0;
      const op = (o) => () => {
        const from = s, want = o === 0 ? [1, 1, 2][s] : 2, cell = from * 2 + o;
        s = cell === 4 ? 1 : want;
        set([S[s]]);
        if (cell === 4) t.say("取り消し済みの予約が、「確定」に戻りました", "仕様では、取り消し済みの予約は変更できません。図の矢印だけを試すと、この誤りは見つかりません。", "bug");
        else if (from === want) t.say("受け付けません。「" + S[s] + "」のままです", "できない操作を、正しく断りました。", "ok");
        else t.say("「" + S[from] + "」から「" + S[s] + "」に変わりました", "仕様どおりです。", "ok");
        goals.hit(cell);
      };
      t.buttons([["承認する", op(0)], ["取り消す", op(1)], ["新しく予約する", () => { s = 0; set([S[0]]); t.say("新しい「仮予約」を作りました"); }]]);
      t.say("「仮予約」から始まります。操作を選んでください");
      const set = t.view(["今の状態"]);
      set([S[0]]);
      const goals = t.goals("試した組み合わせ", names, "6つのマスを全部試しました。図の矢印は3本だけです。残りの3つは「できない操作」で、誤りはその中にありました。");
    },

    "use-case-testing": (t) => {
      t.p("会議室を予約する流れを、条件を変えて動かしてください。通常の流れと、途中で分かれる3つの流れを全部通ります。登録とメールの数まで見ると、誤りが1つ見つかります。");
      const names = ["基本フロー", "代替1：空いた部屋がない", "例外1：人数が範囲外", "例外2：先に予約された"];
      t.form([["n", "人数", { num: [0, 99], v: 6 }], ["time", "時間", ["14〜15時", "10〜11時（混んでいる）"]], ["other", "部屋を選んでいる間に", ["何も起きない", "Bさんが同じ部屋を予約する"]]], "検索して予約する", (v) => {
        const run = (i, out, reg, mail, note, bug) => { log([names[i], out, reg, mail], bug ? [2] : []); t.say(out, note, bug ? "bug" : "ok"); goals.hit(i); };
        if (v.n < 2 || v.n > 12) return run(2, "「人数は2〜12人で入力してください」", "0件", "0通", "一覧は表示されません。目的を達成できずに終わる流れです。");
        if (v.time !== "14〜15時") return run(1, "「空いている会議室がありません」", "0件", "0通", "時間を変えると、手順1に戻って予約できます。別の道を通って、目的を達成する流れです。");
        if (v.other !== "何も起きない") return run(3, "「他の人が予約しました」", "2件（BさんとAさん）", "1通", "画面はエラーなのに、Aさんの予約も登録されています。画面だけを見て終えると、見逃します。", true);
        run(0, "「予約しました」", "1件", "1通", "事後条件の「登録」と「メール」を確かめました。");
      });
      t.say("条件を選んで、予約してください");
      const goals = t.goals("通った流れ", names, "4つの流れを全部通りました。結果は、画面の言葉だけでなく、事後条件（登録とメール）で確かめます。");
      const log = t.log(["流れ", "画面", "登録", "メール"]);
    },

    "classification-tree": (t) => {
      t.p("木の葉（クラス）は7つあります。1件ごとに、部屋、人数、支払いから1つずつ選び、少ない件数で全部の葉に印を付けてください。");
      const leaf = ["部屋A", "部屋B", "人数：下限", "人数：中間", "人数：上限", "請求書", "カード"];
      t.form([["a", "部屋", leaf.slice(0, 2)], ["b", "人数", leaf.slice(2, 5)], ["c", "支払い", leaf.slice(5)]], "1件足す", (v) => {
        const now = [v.a, v.b, v.c].map((x) => leaf.indexOf(x));
        log([t.count, ...leaf.map((_, i) => (now.includes(i) ? "●" : ""))]);
        const fresh = now.filter((i) => goals.hit(i)).length;
        t.say(fresh ? "新しく" + fresh + "つの葉に印が付きました" : "新しい印は付きませんでした", fresh ? "" : "縦に見て、印のない列の葉を選びましょう。", fresh ? "ok" : "");
      });
      t.say("3つの分類から、1つずつ選んでください");
      const goals = t.goals("印の付いた葉", leaf, () => t.count + "件で、全部の葉を使いました。" + (t.count > 3 ? "葉がいちばん多い「人数」の3つに合わせれば、3件で済みます。" : "いちばん少ない件数です。") + "2つの組み合わせまで見るなら6件、全部の組み合わせなら12件です。");
      const log = t.log(["件", ...leaf]);
    },

    "factor-level-table": (t) => {
      t.p("仕様の文から、結果を変えそうな条件（因子）を見つけて押してください。文に書かれていない因子も1つあります。");
      const names = ["権限（2つ）", "予約の種類（2つ）", "人数（3つ）", "備品（2つ）", "ブラウザ（2つ）"], size = [2, 2, 3, 2, 2];
      const pick = ([w, why, i]) => {
        const fresh = i >= 0 && goals.hit(i);
        if (fresh) total *= size[i];
        set([total + "通り"]);
        t.say(i >= 0 ? "「" + names[i].split("（")[0] + "」の手がかりです" : "「" + w + "」は、因子になりにくい言葉です", why, i >= 0 ? "ok" : "");
      };
      let total = 1;
      t.words([["利用者", "後ろに「管理者」も出てきます。操作する人が2種類います。水準は、一般と管理者です。", 0], "は", ["会議室", "この文では、変わらない前提として書かれています。部屋の種類を選べるなら、因子になります。", -1], "を", ["予約できる", "これは確かめたい動きです。変える条件ではありません。", -1], "。", ["1回だけの予約と、毎週の予約", "2つの選択肢があります。水準は、1回だけと毎週です。", 1], "がある。人数は", ["2〜12人", "範囲のある数字です。水準は、下限の2、中間の7、上限の12です。", 2], "。", ["備品も", "付ける、付けないを選べます。水準は、なしとありです。", 3], "一緒に借りられる。", ["管理者", "「利用者」と比べると、操作する人が2種類いると分かります。水準は、一般と管理者です。", 0], "は、他の人の代わりに予約できる。"], pick);
      t.buttons([["日付を書く欄の色", ["日付を書く欄の色", "結果を変えそうにありません。", -1]], ["使うブラウザ", ["使うブラウザ", "文にはありませんが、動作環境の一覧にあります。水準は、EdgeとChromeです。", 4]], ["会社の名前", ["会社の名前", "この仕組みの中では変わりません。", -1]]].map(([l, k]) => [l, () => pick(k)]));
      t.say("上の文と、下の3つの候補から選んでください");
      const set = t.view(["全部を組み合わせた数"]);
      set(["1通り"]);
      const goals = t.goals("見つけた因子", names, "因子が5つそろい、全部の組み合わせは48通りになりました。因子を1つ足すごとに、数が掛け算で増えます。");
    },

    "orthogonal-domain": (t) => {
      const f = (a, b) => ({ n, h }) => (a(n) && b(h) ? "割引" : "なし"), A = (n) => n >= 10, B = (h) => h >= 4;
      t.p("割引の条件は「人数が10人以上、かつ、時間が4時間以上」。A〜Dのプログラムには、境目の誤りが1つずつあります。人数と時間の組を選んで、全部見つけてください。");
      t.variants([["n", "人数", { num: [1, 30] }], ["h", "時間", { num: [1, 12] }]], f(A, B), [
        ["A", f((n) => n > 10, B), "10人を含めていません。"],
        ["B", f((n) => n >= 9, B), "9人でも割引しています。"],
        ["C", f(A, (h) => h > 4), "4時間を含めていません。"],
        ["D", f(A, (h) => h >= 3), "3時間でも割引しています。"]
      ], ({ n, h }) => [n, h], () => t.count + "件で見つけました。片方の境目を試すときに、もう片方を余裕のある値（in）にすると、1件ずつ理由がはっきりします。9人と3時間の組では、どの誤りも見つかりません。");
    },

    "pairwise-testing": (t) => {
      const F = [["ブラウザ", ["Edge", "Chrome", "Safari"]], ["権限", ["一般", "管理者"]], ["言語", ["日本語", "英語"]], ["通知", ["メール", "なし"]]], left = new Set();
      F.forEach(([, a], i) => F.slice(i + 1).forEach(([, b]) => a.forEach((x) => b.forEach((y) => left.add(x + "×" + y)))));
      t.p("4つの因子から、2つの組み合わせ（ペア）を作ると30個あります。1件ずつ足して、残りを0にしてください。いちばん少ない件数は6件です。");
      t.form(F.map(([n, o], i) => [i, n, o]), "この組み合わせを足す", (v) => {
        const x = F.map((_, i) => v[i]);
        let fresh = 0;
        x.forEach((a, i) => x.slice(i + 1).forEach((b) => { if (left.delete(a + "×" + b)) fresh++; }));
        log([t.count, ...x, fresh]);
        set([left.size + "個", left.size ? [...left].slice(0, 6).join("、") + (left.size > 6 ? " など" : "") : "なし"]);
        t.say("新しいペアが" + fresh + "個入りました", fresh === 6 ? "1件で増やせる、いちばん多い数です。" : fresh ? "" : "全部、もう試したペアです。残りのペアを見て選びましょう。", fresh ? "ok" : "");
        if (!left.size) goals.hit(0);
      });
      t.say("1件目を選んで、足してください");
      const set = t.view(["残りのペア", "残りの例"]);
      set(["30個", "Edge×一般 など"]);
      const goals = t.goals("すること", ["30個のペアを全部入れる"], () => t.count + "件で全部のペアが入りました。全部の組み合わせなら24件です。" + (t.count > 6 ? "手で選ぶと、終わりのほうで新しいペアが1個ずつしか増えなくなります。だからツールを使います。" : "いちばん少ない件数です。"));
      const log = t.log(["件", ...F.map((f) => f[0]), "新しいペア"]);
    },

    "advanced-coverage": (t) => {
      const names = ["確定する → 時間を変える", "確定する → 取り消す", "時間を変える → 時間を変える", "時間を変える → 取り消す"];
      t.p("操作を1つずつ試すだけなら、どれも正しく動きます。続けて行う2つの操作（1スイッチ）の4組を全部試し、続けたときだけ起きる誤りを見つけてください。");
      let s = "仮予約", last = "", changes = 0;
      const go = (op) => () => {
        if (op === "新しく予約する") { s = "仮予約"; last = ""; changes = 0; set([s, "－"]); return t.say("新しい「仮予約」を作りました"); }
        const ok = op === "確定する" ? s === "仮予約" : op === "時間を変える" ? s === "確定" : s !== "取り消し済み";
        if (!ok) return t.say("「" + s + "」では、この操作はできません", "「新しく予約する」で、最初からやり直せます。");
        const pair = names.indexOf(last + " → " + op), bug = pair === 2;
        if (op === "時間を変える") changes++;
        s = op === "取り消す" ? "取り消し済み" : "確定";
        set([s, (last ? last + " → " : "") + op]);
        last = op;
        const fresh = goals.hit(pair);
        if (bug) t.say("2回目の変更で、古い時間が残りました", "1回だけの変更では起きません。前の操作の影響が残る誤りです。", "bug");
        else t.say("「" + s + "」になりました", pair >= 0 ? (fresh ? "続けて行う組を、1つ確かめました。" : "この組は、もう確かめています。") : "1つ目の操作です。続けて、次の操作をしてください。", fresh ? "ok" : "");
      };
      t.buttons(["確定する", "時間を変える", "取り消す", "新しく予約する"].map((o) => [o, go(o)]));
      t.say("「仮予約」から始まります。操作を選んでください");
      const set = t.view(["今の状態", "直前の2つの操作"]);
      set([s, "－"]);
      const goals = t.goals("確かめた1スイッチ", names, "4つの組を全部確かめました。誤りは「時間を変える」を2回続けたときだけ出ます。操作を1つずつ試す0スイッチでは、見つかりません。");
    },

    "basis-path-testing": (t) => {
      const names = ["1→3→5→7→8（基本）", "1→2→8（人数の判定を変える）", "1→3→4→5→7→8（時間の判定を変える）", "1→3→5→6→7→8（会員の判定を変える）"];
      t.p("人数、時間、会員を選んで、プログラムを動かしてください。通った道筋が表示されます。独立した4本の道筋を、全部通ります。");
      t.form([["n", "人数", { num: [0, 99], v: 6 }], ["h", "時間", { num: [1, 12], v: 2 }], ["m", "会員か", ["いいえ", "はい"]]], "動かす", ({ n, h, m }) => {
        const bad = n < 2 || n > 12, path = bad ? [1, 2, 8] : [1, 3, ...(h >= 4 ? [4] : []), 5, ...(m === "はい" ? [6] : []), 7, 8], key = path.join("→");
        const r = bad ? "人数エラー" : yen(h * 1000 * (h >= 4 ? 0.8 : 1) - (m === "はい" ? 500 : 0)), i = names.findIndex((x) => x.startsWith(key + "（"));
        log([n, h, m, key, r]);
        mark(bad ? [0, 1] : [0, 2, 3, ...(h >= 4 ? [4] : []), 5, ...(m === "はい" ? [6] : []), 7]);
        if (goals.hit(i)) t.say(key + " を通りました", "新しい道筋です。結果は、" + r + "です。", "ok");
        else t.say(key + " を通りました", i < 0 ? "基本の道筋から、判定を2つ同時に変えています。失敗したときに、どちらが原因か分かりません。1つずつ変えましょう。" : "この道筋は、もう通っています。");
      });
      t.say("値を選んで、動かしてください");
      const mark = t.code(["1  人数は、2人より少ないか、12人より多いか", "2      「人数エラー」を返す", "3  料金 ＝ 時間 × 1,000", "3  4時間以上か", "4      料金を20%引きにする", "5  会員か", "6      料金から500円を引く", "7  料金を返す"]);
      const goals = t.goals("通った道筋", names, "4本を全部通りました。複雑度の4（判定の数3＋1）と同じ数です。ただし、4時間と3時間の境目や、会員で4時間以上のときは、まだ試していません。");
      const log = t.log(["人数", "時間", "会員", "道筋", "結果"]);
    },

    "branch-coverage": (t) => {
      const names = ["会員である", "会員でない", "3時間より長い", "3時間以下"], lines = new Set();
      t.p("時間と会員を選んで、テストを1件ずつ足してください。色の付いた行が、今のテストで通った行です。「命令」と「分かれ道」の割合の違いを見ながら、両方を100%にします。");
      t.form([["h", "時間", { num: [1, 12], v: 4 }], ["m", "会員か", YN]], "テストを足す", ({ h, m }) => {
        const mem = m === "はい", long = h > 3, hit = [1, 2, ...(mem ? [3] : []), 4, ...(long ? [5] : []), 6];
        hit.forEach((i) => lines.add(i));
        mark(hit);
        const a = goals.hit(mem ? 0 : 1), b = goals.hit(long ? 2 : 3), st = Math.round(lines.size / 6 * 100), br = goals.size() * 25;
        set([lines.size + " / 6（" + st + "%）", goals.size() + " / 4（" + br + "%）"]);
        log([h, m, yen(h * 1000 * (mem ? 0.8 : 1) - (long ? 500 : 0)), st + "%", br + "%"]);
        if (st === 100 && br < 100) t.say("命令は100%ですが、分かれ道は" + br + "%です", "「中に入らずに進む」道を、まだ通っていません。書かれていないので、気づきにくい道です。");
        else t.say(a || b ? "新しい分かれ道を通りました" : "新しい分かれ道はありません", "", a || b ? "ok" : "");
      });
      t.say("テストを1件足してください");
      const mark = t.code(["def fee(hours, member):", "    price = hours * 1000", "    if member:", "        price = price * 0.8", "    if hours > 3:", "        price = price - 500", "    return price"]);
      const set = t.view(["通った命令", "通った分かれ道"]);
      set(["0 / 6（0%）", "0 / 4（0%）"]);
      const goals = t.goals("通った分かれ道", names, () => t.count + "件で、分かれ道が全部通りました。" + (t.count > 2 ? "反対の条件をまとめて選べば、2件で済みます。" : "いちばん少ない件数です。") + "100%でも、3時間と4時間の境目が正しいとは限りません。");
      const log = t.log(["時間", "会員", "料金", "命令", "分かれ道"]);
    },

    "data-flow-testing": (t) => {
      const names = ["定義1 → 使用A", "定義1 → 使用B", "定義2 → 使用A", "定義2 → 使用B"];
      t.p("仕様は「1時間1,000円。会員は800円。5時間以上なら合計から1割引」。このプログラムには、計算の誤りが1つあります。1時間の値段（rate）を作る所と使う所の組を全部通して、見つけてください。");
      t.form([["m", "会員か", YN], ["h", "時間", { num: [1, 12], v: 5 }]], "料金を計算する", ({ m, h }) => {
        const mem = m === "はい", long = h >= 5, want = h * (mem ? 800 : 1000) * (long ? 0.9 : 1), got = long ? h * 800 * 0.9 : want, i = (mem ? 2 : 0) + (long ? 0 : 1);
        mark([0, ...(mem ? [1] : []), long ? 2 : 3]);
        log([m, h, names[i], yen(want), yen(got)], want !== got ? [4] : []);
        const fresh = goals.hit(i);
        if (want !== got) t.say("仕様では" + yen(want) + "、実際は" + yen(got) + "でした", "使用Aの所が、rateを使わず、いつも800円で計算しています。会員で試すと合ってしまうので、気づけません。", "bug");
        else t.say(yen(got) + "で、仕様どおりです", names[i] + (fresh ? "を通りました。" : "は、もう通っています。"), fresh ? "ok" : "");
      });
      t.say("会員と時間を選んでください");
      const mark = t.code(["定義1  rate に 1,000 を入れる", "定義2  会員なら、rate に 800 を入れ直す", "使用A  5時間以上なら、時間 × rate × 0.9", "使用B  5時間未満なら、時間 × rate"]);
      const goals = t.goals("通った組", names, "4つの組を全部通りました。「会員で5時間」と「会員でない人で1時間」の2件でも、分かれ道は全部通ります。しかし、その2件では誤りが見つかりません。");
      const log = t.log(["会員", "時間", "通った組", "仕様の料金", "実際の料金"]);
    },

    "event-synchronization-graph": (t) => {
      const R = ["R1：知らせを頼む → 終わりを伝える", "R2：終わりを伝える"], N = ["N0：終わりを受ける", "N1：頼みを受ける → 終わりを受ける"];
      const names = ["R1 と N0", "R1 と N1", "R2 と N0", "R2 と N1"];
      t.p("2つのタスクの道筋を1つずつ選んで、一緒に動かしてください。相手が受け取るまで、どちらも先へ進めません。両方が最後まで進む組を見つけます。");
      t.form([["r", "登録タスク", R], ["n", "通知タスク", N]], "一緒に動かす", (v) => {
        const send = v.r === R[0] ? ["頼み", "終わり"] : ["終わり"], wait = v.n === N[1] ? ["頼み", "終わり"] : ["終わり"], done = [];
        while (send.length && wait.length && send[0] === wait[0]) { done.push(send.shift()); wait.shift(); }
        const ok = !send.length && !wait.length, i = R.indexOf(v.r) * 2 + N.indexOf(v.n), stuck = ok ? "両方が終わりました" : "登録は「" + send[0] + "」を渡したい。通知は「" + wait[0] + "」を待っている";
        log([names[i], done.join(" → ") || "なし", stuck], ok ? [] : [2]);
        t.say(ok ? "両方のタスクが、最後まで進みました" : "2つとも、待ったまま止まりました", ok ? "協調パスです。テストケースのもとになります。" : stuck + "ので、進めません。", ok ? "ok" : "bug");
        goals.hit(i);
      });
      t.say("道筋を選んで、動かしてください");
      const goals = t.goals("試した組", names, "最後まで進むのは「R1 と N1」「R2 と N0」の2つだけです。残りの2つは、「頼む」と「受ける」の回数が合いません。テストの期待結果には「両方のタスクが終了する」を必ず入れます。");
      const log = t.log(["組", "渡せたもの", "結果"]);
    },

    "whitebox-coverage": (t) => {
      const rows = [], rule = (x) => (x[0] || x[1]) && x[2], names = ["分岐網羅：結果の真と偽", "条件網羅：3つの条件の真と偽", "MC/DC：会員の効き目", "MC/DC：4人以下の効き目", "MC/DC：未払いなしの効き目"];
      t.p("予約できる条件は「（会員、または4人以下）で、かつ、未払いがない」。テストを1件ずつ足して、どの基準が満たされていくかを見てください。MC/DCまで、最も少なくて4件です。");
      t.form([["a", "会員か", YN], ["b", "4人以下か", YN], ["c", "未払いがないか", YN]], "テストを足す", (v) => {
        const x = [v.a, v.b, v.c].map((y) => y === "はい"), before = goals.size();
        rows.push(x);
        log([rows.length, v.a, v.b, v.c, rule(x) ? "予約できる" : "予約できない"]);
        if (rows.some(rule) && rows.some((r) => !rule(r))) goals.hit(0);
        if ([0, 1, 2].every((i) => rows.some((r) => r[i]) && rows.some((r) => !r[i]))) goals.hit(1);
        [0, 1, 2].forEach((i) => { if (rows.some((p) => rows.some((q) => rule(p) !== rule(q) && p.every((_, k) => (p[k] !== q[k]) === (k === i))))) goals.hit(2 + i); });
        const n = goals.size() - before;
        t.say(rule(x) ? "予約できます" : "予約できません", n ? "新しく" + n + "つの基準を満たしました。" : "満たした基準は増えません。前のテストと、条件を1つだけ変えてみましょう。", n ? "ok" : "");
      });
      t.say("3つの条件を選んで、テストを足してください");
      const goals = t.goals("満たした基準", names, () => rows.length + "件で、全部の基準を満たしました。" + (rows.length > 4 ? "4件でも満たせます。" : "") + "分岐網羅は2件で満たせますが、どの条件が効いたかまでは分かりません。");
      const log = t.log(["件", "会員", "4人以下", "未払いなし", "結果"]);
    },

    "checklist": (t) => {
      const MAX = 20, names = ["空のまま送ると、足りない項目が分かる", "20文字ちょうどは、登録できる", "21文字は、断られる", "エラーの後も、入力した内容が残っている", "2回続けて押しても、登録は1件"];
      t.p("会議名（20文字まで）を登録する画面です。5つの項目を順に確かめてください。「問題あり」が2つあります。");
      let n = 0, last = null;
      const f = t.form([["s", "会議名", { text: true }]], "登録する", ({ s }) => {
        const same = last === s && s !== "";
        if (!s) { goals.hit(0); last = null; return t.say("「会議名を入れてください」", "項目1は、問題なしです。", "ok"); }
        if (s.length > MAX) { goals.hit(2); goals.hit(3); last = null; f.s.value = ""; return t.say("「20文字以内で入れてください」と出ましたが、入力が消えました", "項目3は、問題なしです。項目4は、問題ありです。入れ直しになってしまいます。", "bug"); }
        n++; last = s; set([n + "件"]);
        if (same) { goals.hit(4); return t.say("同じ会議が、もう1件登録されました", "項目5は、問題ありです。続けて押すと、二重に登録されます。", "bug"); }
        if (s.length === MAX) goals.hit(1);
        t.say("登録できました（" + s.length + "文字）", s.length === MAX ? "項目2は、問題なしです。" : "チェックリストの項目に合わせて、値を変えてみましょう。", s.length === MAX ? "ok" : "");
      });
      t.buttons([["20文字を入れる", () => { f.s.value = "1234567890".repeat(2); t.say("20文字を入れました", "「登録する」を押してください。"); }], ["21文字を入れる", () => { f.s.value = "1234567890".repeat(2) + "1"; t.say("21文字を入れました", "「登録する」を押してください。"); }], ["空にする", () => { f.s.value = ""; t.say("空にしました", "「登録する」を押してください。"); }]]);
      t.say("チェックリストを見ながら、操作してください");
      const set = t.view(["登録された件数"]);
      set(["0件"]);
      const goals = t.goals("確かめた項目", names, "5つの項目を全部確かめました。思いつきで触るだけだと、「エラーの後」や「2回続けて押す」は忘れやすい項目です。");
    },

    "defect-hypothesis": (t) => {
      const places = [["詳細の画面", 0, "10:00と表示されました"], ["部屋の写真", -1], ["お知らせのメール", 1, "1:00と書かれています"], ["パスワードの変更", -1], ["CSVの出力", 2, "1:00と書かれています"], ["管理者の画面", 3, "10:00と表示されました"], ["備品の名前", -1], ["カレンダーとの連携", 4, "1:00に入っています"]];
      const bad = [1, 2, 4], names = places.filter((p) => p[1] >= 0).map((p) => p[0]);
      t.p("予約の一覧で、10:00の予約が1:00と表示されました。原因は「時刻を日本の時刻に直し忘れた」ことです。仮説は「時刻を表示するほかの場所でも、同じ忘れがある」。関係のある5か所だけを選んで、確かめてください。");
      let waste = 0;
      t.buttons(places.map(([name, i, r]) => [name, (b) => {
        b.disabled = true;
        if (i < 0) { waste++; return t.say(name + "は、問題ありません", "時刻を表示しない場所です。この仮説では、調べる理由がありません。"); }
        const ng = bad.includes(i);
        t.say(name + "：" + r, ng ? "予測どおり、9時間ずれています。同じ原因の仲間です。" : "正しい時刻です。ここでは、仮説が外れました。", ng ? "bug" : "ok");
        goals.hit(i);
      }]));
      t.say("10:00の予約を登録しました。確かめる場所を選んでください");
      const goals = t.goals("確かめた場所", names, () => "5か所を調べ、3か所で同じ誤りを見つけました。" + (waste ? "仮説と関係のない場所も" + waste + "か所調べました。" : "関係のない場所は、1つも調べませんでした。") + "外れた2か所も、「確かめた」と記録に残します。");
    },

    "error-guessing": (t) => {
      const acts = [["ふつうに予約する", -1, "1件登録されました"], ["「予約する」をすばやく2回押す", 0, "2件登録されました"], ["会議名に空白だけを入れる", 1, "名前のない予約が登録されました"], ["人数を7人にする", -1, "1件登録されました"], ["会議名に「<b>」を入れる", -1, "そのままの文字で表示されました"], ["人数に全角の「６」を入れる", 2, "画面が真っ白になりました"], ["別の会議室を選ぶ", -1, "1件登録されました"], ["23:00〜翌1:00で予約する", 3, "料金がマイナス22,000円になりました"]];
      t.p("初めて見る予約の画面に、不具合が4つ隠れています。操作は6回までです。起きそうな所を予想して、全部見つけてください。");
      let left = 6;
      const bs = t.buttons(acts.map(([name, i, r]) => [name, (b) => {
        b.disabled = true;
        left--;
        set([left + "回"]);
        t.say(r, i >= 0 ? "予想が当たりました。" : name.includes("<b>") ? "狙いどころですが、ここは正しく作られていました。外れることもあります。" : "ふつうの操作なので、問題は起きにくい所です。", i >= 0 ? "bug" : "");
        goals.hit(i);
        if (!left && goals.size() < 4) { bs.forEach((x) => { x.disabled = true; }); t.say(r + "。操作の回数がなくなりました", "ふつうの操作より、二度押し、空白、全角、日付の変わり目を狙います。「最初からやり直す」で、もう一度試せます。"); }
      }]));
      t.say("操作を選んでください");
      const set = t.view(["残りの回数"]);
      set(["6回"]);
      const goals = t.goals("見つけた不具合", ["二度押し", "空白だけ", "全角の数字", "日付の変わり目"], () => (6 - left) + "回の操作で、4つを見つけました。見つけた不具合は、一覧に足しておくと、次の予想の材料になります。");
    },

    "experience-attacks": (t) => {
      const f = ({ h }) => yen(h * 1500);
      t.p("自動テストを確かめるために、料金のプログラムへわざと誤りを入れました。正しい料金は「1時間1,500円」です。A〜Cの誤りを全部見つけられる、時間の値を選んでください。");
      t.variants([["h", "時間", { num: [0, 12], v: 1 }]], f, [
        ["A", ({ h }) => yen(h * (h < 3 ? 1500 : 1400)), "3時間から、1時間1,400円で計算します。"],
        ["B", ({ h }) => yen(Math.max(1, h) * 1500), "0時間でも、1時間分の料金を取ります。"],
        ["C", ({ h }) => yen(Math.min(8, h) * 1500), "8時間より長いと、8時間分しか計算しません。"]
      ], ({ h }) => [h], "3つの誤りを全部見つけました。「1時間」だけを試す自動テストは、いつも合格しますが、どの誤りも見逃します。わざと壊すと、テストの弱さが分かります。");
    },

    "exploratory-testing": (t) => {
      const K = ["人数", "会議名"], NEW = { "人数": ["8人", "10人"], "会議名": ["週次会議", "月次会議"] };
      t.p("同じ予約を、2つの画面で開いています。片方で人数か会議名を変えて保存し、もう片方では別の項目を変えて保存すると、何が起きるでしょうか。気づいたことから、次の操作を決めてください。");
      const saved = { "人数": "6人", "会議名": "定例" }, scr = [{ ...saved }, { ...saved }], turn = { "人数": 0, "会議名": 0 };
      const show = () => set([saved, scr[0], scr[1]].map((o) => o["人数"] + "、" + o["会議名"]));
      const save = (i, k) => () => {
        const other = K[1 - K.indexOf(k)], stale = scr[i][other] !== saved[other], old = saved[other];
        scr[i][k] = NEW[k][turn[k]++ % 2];
        Object.assign(saved, scr[i]);
        show();
        const name = "画面" + "AB"[i];
        if (stale) { goals.hit(K.indexOf(other)); t.say(k + "を変えたら、" + other + "が「" + old + "」から「" + saved[other] + "」に戻りました", "変えたのは" + k + "だけです。" + name + "の古い内容を、全部上書きしているようです。" + (goals.has(0) && goals.has(1) ? "" : "それなら、もう1つの項目でも起きるはずです。"), "bug"); }
        else { t.say(k + "を「" + saved[k] + "」に変えました", reopened === i && (goals.has(0) || goals.has(1)) ? "開き直してから保存すると、ほかの項目は戻りません。予想が当たっていそうです。" : "もう片方の画面は、古い内容のままです。", "ok"); if (reopened === i && (goals.has(0) || goals.has(1))) goals.hit(2); }
        reopened = -1;
      };
      let reopened = -1;
      const open = (i) => () => { Object.assign(scr[i], saved); reopened = i; show(); t.say("画面" + "AB"[i] + "を開き直しました", "保存されている内容と、同じになりました。"); };
      t.buttons([0, 1].flatMap((i) => { const n = "画面" + "AB"[i]; return [[n + "で人数を変えて保存", save(i, "人数")], [n + "で会議名を変えて保存", save(i, "会議名")], [n + "を開き直す", open(i)]]; }));
      t.say("画面Aか画面Bの操作を選んでください");
      const set = t.view(["保存されている内容", "画面Aに見えている内容", "画面Bに見えている内容"]);
      show();
      const goals = t.goals("気づきたいこと", ["人数が、勝手に元へ戻る", "会議名も、勝手に元へ戻る", "その後、開き直してから保存すれば、戻らない"], "「古い画面の内容を、全部上書きしている」という予想を、3つの結果で確かめました。見たことから予想し、予想が正しければ起きるはずのことを試すのが、探索的テストです。");
    },

    "session-based-testing": (t) => {
      const days = [[6, 3], [5, 2], [6, 0]];
      t.p("チャーターは20個。3人が1日に2回ずつ行うので、1日に6個の計画です。1日ずつ進め、3日目の終わりに、あと何日かかるかを見積もってください。");
      let d = 0, left = 20;
      const [next] = t.buttons([["1日進める", () => {
        const [done, add] = days[d++];
        left += add - done;
        log([d + "日目", done + "個", add + "個", left + "個"]);
        set([d + "日", left + "個"]);
        goals.hit(d - 1);
        t.say(done + "個が終わり、" + add + "個が新しく見つかりました", d < 3 ? "残りは" + left + "個です。" : "残りは8個です。下の欄で見積もってください。", "ok");
        if (d === 3) next.disabled = true;
      }]]);
      t.form([["a", "あと何日かかるか", { num: [1, 20] }], ["b", "あと1日で終えるなら、行わない数", { num: [0, 20] }]], "見積もる", ({ a, b }) => {
        if (d < 3) return t.say("まだ" + d + "日目です", "3日目まで進めてから、見積もりましょう。");
        if (a === 2 && b === 2) { t.say("合っています", "残り8個 ÷ 1日6個で、あと2日です。1日で終えるなら、8 − 6 ＝ 2個を行わないと決めます。", "ok"); return goals.hit(3); }
        t.say("もう一度考えてみましょう", (a === 2 ? "日数は合っています。" : "日数は、残りの8個を1日の6個で割り、切り上げます。") + (b === 2 ? "行わない数は合っています。" : "行わない数は、残りから1日にできる数を引きます。"));
      });
      t.say("「1日進める」を押してください");
      const set = t.view(["終わった日数", "残りのチャーター"]);
      set(["0日", "20個"]);
      const goals = t.goals("すること", ["1日目を終える", "2日目を終える", "3日目を終える", "残りの日数を見積もる"], "4日の計画でしたが、全部で5日かかります。毎日「終わった数」と「増えた数」を記録したので、3日目の時点で分かりました。");
      const log = t.log(["日", "終わった数", "増えた数", "残り"]);
    },

    "model-based-testing": (t) => {
      const M = { "なし": { "予約": "予約済み" }, "予約済み": { "変更": "予約済み", "取り消し": "取り消し済み", "入室": "利用中" }, "利用中": { "延長": "利用中", "終了": "終了" }, "取り消し済み": {}, "終了": {} };
      const names = Object.keys(M).flatMap((s) => Object.keys(M[s]).map((a) => s + " → " + a));
      t.p("左がモデル（仕様から作った図）、右が実際のシステムです。操作を1つ進めるごとに、2つの状態を比べます。6本の矢印を全部通して、ずれる所を見つけてください。");
      let m = "なし", real = "なし";
      const step = (op) => {
        const from = m, to = M[m][op];
        if (!to) return t.say("「" + m + "」では、「" + op + "」はできません", "モデルにない組み合わせです。「断られるはず」のテストになります。");
        m = to;
        real = from === "利用中" && op === "延長" ? "予約済み" : to;
        set([m, real]);
        const fresh = goals.hit(names.indexOf(from + " → " + op));
        if (m !== real) { t.say("モデルは「" + m + "」、システムは「" + real + "」です", "ずれた瞬間に止めたので、原因は「延長」だと分かります。最初の状態に戻して、続けてください。", "bug"); stop(true); }
        else t.say("どちらも「" + m + "」です", fresh ? "新しい矢印を通りました。" : "この矢印は、もう通っています。", fresh ? "ok" : "");
      };
      const stop = (on) => bs.slice(0, 7).forEach((b) => { b.disabled = on; });
      const back = () => { m = real = "なし"; set([m, real]); stop(false); };
      const ops = ["予約", "変更", "取り消し", "入室", "延長", "終了"];
      const bs = t.buttons([...ops.map((o) => [o, () => step(o)]), ["矢印を1本、くじで進む", () => { const o = Object.keys(M[m]); if (!o.length) return t.say("「" + m + "」から出る矢印はありません", "最初の状態に戻してください。"); step(o[Math.floor(Math.random() * o.length)]); }], ["最初の状態に戻す", () => { back(); t.say("「なし」に戻しました"); }]]);
      t.say("「なし」から始まります。操作を選んでください");
      const set = t.view(["モデルの状態", "システムの状態"]);
      set([m, real]);
      const goals = t.goals("通った矢印", names, "6本を全部通り、「延長」の誤りを見つけました。手で選ぶ代わりに、この手順をプログラムに作らせるのが、モデルベースドテストです。");
    },

    "model-checking": (t) => {
      const all = ["0,0", "1,0", "0,1", "2,0", "0,2", "1,1"], text = ["何も持っていない", "", "両方を使っている"];
      t.p("Aさんは会議室、投影機の順に押さえます。Bさんは投影機、会議室の順です。どちらを先に進めるかを選び、行ける6つの状態を全部通ってください。その中に、2人とも動けなくなる状態があります。");
      let a = 0, b = 0;
      const show = () => set([a === 1 ? "会議室だけを持っている" : text[a], b === 1 ? "投影機だけを持っている" : text[b], "(" + a + "," + b + ")"]);
      const can = (who) => {
        const room = a >= 1 || b === 2, proj = b >= 1 || a === 2;
        return who ? (b === 0 ? !proj : b === 1 ? !room : true) : (a === 0 ? !room : a === 1 ? !proj : true);
      };
      const go = (who) => () => {
        if (!can(who)) return t.say((who ? "Bさん" : "Aさん") + "は、相手が返すまで待っています", !can(1 - who) ? "相手も待っているので、だれも進めません。" : "もう1人を進めてください。");
        if (who) b = (b + 1) % 3; else a = (a + 1) % 3;
        show();
        goals.hit(all.indexOf(a + "," + b));
        if (!can(0) && !can(1)) t.say("2人とも、動けなくなりました", "Aさんは投影機を、Bさんは会議室を待っています。デッドロックです。最初に戻して、残りの状態を調べてください。", "bug");
        else t.say("(" + a + "," + b + ") に進みました", "", "ok");
      };
      t.buttons([["Aさんを進める", go(0)], ["Bさんを進める", go(1)], ["最初の状態に戻す", () => { a = b = 0; show(); t.say("(0,0) に戻しました"); }]]);
      t.say("2人とも、何も持っていません。進める人を選んでください");
      const set = t.view(["Aさん", "Bさん", "状態の組"]);
      show();
      const goals = t.goals("通った状態（Aさん,Bさん）", all.map((s) => "(" + s + ")"), "行ける状態を全部調べ、(1,1) で止まると分かりました。2人とも会議室から先に押さえるように直せば、この状態には行けなくなります。モデル検査では、これを道具が行います。");
      goals.hit(0);
    },

    "static-review": (t) => {
      const names = ["例外が、いつ、だれに当たるか", "境目の時刻", "だれが、何を見て決めるか", "言葉が指す範囲"];
      t.p("仕様書の1文です。このままでは、テストの期待結果を書けない言葉が4つあります。見つけて押してください。");
      t.words([["予約", "会議室の予約のことだと分かります。この文では、困りません。", -1], "は、", ["原則として", "例外があるという意味です。当日の予約を断るのか、だれなら認めるのかが決まりません。", 0], "利用日の", ["前日まで", "前日の23:59までか、業務の終わりまでかで、結果が変わります。", 1], "に行うものとし、", ["必要に応じて", "どんなときに変更してよいのかが、分かりません。", 2], ["管理者", "だれが行うかが書かれています。ここは、はっきりしています。", -1], "が", ["変更", "日時や人数だけか、取り消しも含むのかが分かりません。", 3], "できる。"], ([w, why, i]) => { goals.hit(i); t.say((i >= 0 ? "質問が要ります：" : "") + "「" + w + "」", why, i >= 0 ? "ok" : ""); });
      t.say("あいまいな言葉を押してください");
      const goals = t.goals("見つけた質問", names, "1つの短い文から、4つの質問が出ました。プログラムを動かす前に見つけたので、作り直しがいりません。");
    },

    "test-architecture-methods": (t) => {
      t.p("8つの観点を、5つの箱（テストコンテナ）に分けてください。前の箱が合格してから、次の箱へ進みます。");
      t.sort([
        ["① 人数の上限と下限", 1, "1つの機能だけで確かめられます。"],
        ["② 取り消すと、空きに戻る", [1, 2], "「1つの機能」と「業務の流れ」のどちらでもかまいません。片方に決めて、理由を書きます。"],
        ["③ 300人で使っても、2秒以内", 4, "動きが正しくなってから測ります。専用の環境も要ります。"],
        ["④ スマートフォンでも、崩れない", 3, "画面が決まってから行います。何人かで分担できます。"],
        ["⑤ 予約から利用、集計まで通る", 2, "機能が正しい前提で、つながりを見ます。"],
        ["⑥ 権限のない人は、他人の予約を消せない", 1, "1つの機能だけで確かめられます。"],
        ["⑦ メールのサーバーにつながる", 0, "つながらなければ、ほかを試しても意味がありません。"],
        ["⑧ 料金の計算が正しい", 1, "1つの機能だけで確かめられます。"]
      ], ["1. つなぎ目の確認", "2. 1つの機能", "3. 業務の流れ", "4. いろいろな端末", "5. 負荷"], "全部を箱に入れました。大切なのは、分け方そのものより、「なぜこの順番か」を言えることです。");
    },

    "tame": (t) => {
      t.p("仕様は「予約の開始10分前に、予約した人へメールで知らせる。取り消したときは、知らせない」。枝に書いた8つの言葉を、置く場所に分けてください。");
      t.sort([
        ["知らせるのは、開始の10分前", 0, "仕様に書いてあることです。読み取った内容として、分析の図に置きます。"],
        ["5分前に予約したら、どうなるのか", 1, "仕様に答えがありません。質問にします。"],
        ["1人に、1通だけ届くか", 2, "何を確かめるかを表しています。「1通だけ」は、仕様に書かれていない所まで広げた観点です。"],
        ["時計を進められる環境を使う", 3, "どう確かめるかです。早めに用意を頼めます。"],
        ["予約した人に、メールで送る", 0, "仕様に書いてあることです。"],
        ["取り消した後は、届かないか", 2, "確かめる内容です。「届かない」ことも、立派な観点です。"],
        ["境界値分析で、9分前と10分前と11分前を選ぶ", 3, "使う技法も、作業観点です。"],
        ["メールが送れなかったら、もう一度送るのか", 1, "仕様に答えがありません。失敗したときの動きは、よく抜けます。"]
      ], ["分析：書いてあること", "分析：書かれていないこと", "設計：テスト観点", "設計：作業観点"], "8つを全部置きました。「書かれていないこと」は質問に、「作業観点」は準備の依頼になります。テストケースを書く前に、2つの仕事を始められます。");
    },

    "viewpoint-modeling": (t) => {
      t.p("思いついた言葉を広げただけの枝です。4つのまとまりに整理してください。");
      t.sort([
        ["13人", 0, "上限の12人を超えた人数です。"],
        ["赤い字", 1, "エラーだと伝えるための見せ方です。"],
        ["文字が切れる", 2, "小さい画面で起きる、表示の問題です。"],
        ["二度押し", 3, "通信を待つ間に、もう一度押してしまう操作です。"],
        ["定員", 0, "部屋ごとの人数の決まりです。"],
        ["スマートフォン", 2, "使う端末の種類です。"],
        ["遅い", 3, "通信の速さで変わります。"],
        ["エラー", 1, "失敗したことの伝え方です。"]
      ], ["人数の決まり", "エラーの伝え方", "端末と表示", "通信と操作"], "まとまりに名前が付きました。「通信と操作の仲間なら、ほかに何があるか」と考えると、「途中で画面を閉じる」のような、まだ出ていない観点が見つかります。");
    },

    "concurrency-testing": (t) => {
      t.p("残り1個の備品を、AさんとBさんが同時に借ります。処理は「残りを読む」「1を引いて書く」の2歩です。進める順番を選んで、2人とも借りられてしまう順番を見つけてください。");
      let stock, a, lock = false, owner;
      const N = ["Aさん", "Bさん"], act = ["まだ", "残りを読んだ", "借りられた", "断られた"];
      const show = () => set([stock + "個", ...a.map((x) => act[x.s] + (x.s === 1 ? "（" + x.v + "個）" : "")), lock ? "あり" : "なし"]);
      const init = () => { stock = 1; owner = -1; a = [{ s: 0 }, { s: 0 }]; show(); };
      const go = (i) => () => {
        const me = a[i];
        if (me.s > 1) return t.say(N[i] + "は、もう終わっています", "もう1人を進めるか、「もう一度」を押してください。");
        if (me.s === 0) {
          if (lock && owner === 1 - i) return t.say(N[i] + "は、鍵が空くのを待っています", "もう1人が書き終わるまで、読むこともできません。");
          me.v = stock; me.s = stock > 0 ? 1 : 3;
          if (lock && me.s === 1) owner = i;
          show();
          t.say(me.s === 1 ? N[i] + "が読みました。残りは" + stock + "個です" : N[i] + "は「残りがありません」と断られました");
        } else { stock = me.v - 1; me.s = 2; owner = -1; show(); t.say(N[i] + "が、" + me.v + "から1を引いて、" + stock + "と書きました", "借りられました。"); }
        if (a.every((x) => x.s > 1)) {
          const both = a.every((x) => x.s === 2);
          if (both) t.say("1個しかないのに、2人とも借りられました", "2人とも「残り1個」を読んだ後に、書いたからです。", "bug");
          else t.say("借りられたのは1人だけです", lock ? "鍵があるので、読んでから書くまでの間に、ほかの人は入れません。" : "この順番なら、正しく動きます。だから、ふつうに試しても見つかりません。", "ok");
          goals.hit(both ? 1 : lock ? 2 : 0);
        }
      };
      t.buttons([["Aさんを1歩進める", go(0)], ["Bさんを1歩進める", go(1)], ["もう一度（鍵なし）", () => { lock = false; init(); t.say("鍵なしで、最初に戻しました"); }], ["もう一度（鍵あり）", () => { lock = true; init(); t.say("鍵ありで、最初に戻しました", "読んでから書くまで、1人ずつしか進めません。"); }]]);
      t.say("進める人を選んでください");
      const set = t.view(["残り", "Aさん", "Bさん", "鍵"]);
      init();
      const goals = t.goals("見つけること", ["鍵なしで、1人だけ借りられる順番", "鍵なしで、2人とも借りられる順番", "鍵ありで、1人だけ借りられること"], "順番によって、結果が変わることを確かめました。実際のテストでは、間に「待ち」を入れて、わざとこの順番を作ります。");
    },

    "load-testing": (t) => {
      const P = [[1, 0.6, 0, 3], [10, 0.7, 0, 15], [30, 0.9, 0, 42], [50, 1.6, 0.2, 71], [70, 4.8, 3.5, 97], [100, 12, 20, 100]];
      t.p("目標は「90%の応答が2秒以内、エラーは1%未満」。人数を変えて測り、目標を満たすいちばん多い人数を、1人の単位で見つけてください。（数字は例題2の表をもとにした、説明用の計算です）");
      const ok = new Set(), ng = new Set();
      t.form([["n", "同時に使う人数", { num: [1, 100], v: 10 }]], "測る", ({ n }) => {
        const k = Math.max(1, P.findIndex((p) => p[0] >= n)), [p, q] = [P[k - 1], P[k]], r = (n - p[0]) / (q[0] - p[0]), at = (i) => p[i] + (q[i] - p[i]) * r;
        const sec = at(1), err = at(2), good = sec <= 2 && err < 1;
        (good ? ok : ng).add(n);
        log([n + "人", sec.toFixed(2) + "秒", err.toFixed(1) + "%", Math.round(at(3)) + "%", good ? "満たす" : "満たさない"], good ? [] : [sec > 2 ? 1 : 2, 4]);
        if (n === 50) goals.hit(0);
        if (!good) goals.hit(1);
        const edge = [...ok].find((x) => ng.has(x + 1));
        if (edge) { t.say(edge + "人までは満たし、" + (edge + 1) + "人で超えます", "目標の50人に対して、余裕はあまりありません。", "ok"); return goals.hit(2); }
        t.say(n + "人は、目標を" + (good ? "満たします" : "満たしません"), !ng.size ? "もっと増やして、満たさなくなる人数を探しましょう。" : !ok.size ? "人数を減らして、満たす人数を探しましょう。" : Math.max(...ok) + "人と" + Math.min(...ng) + "人の間に、境目があります。");
      });
      t.say("人数を入れて、測ってください");
      const goals = t.goals("すること", ["予想した50人で測る", "目標を満たさなくなる人数を見つける", "境目を、1人の単位で見つける"], "「50人で合格」だけでなく、「あと何人で超えるか」まで答えられるようになりました。50人の先で、応答が急に延びることも報告します。");
      const log = t.log(["人数", "90%の応答", "エラー", "データベースのCPU", "目標"]);
    },

    "performance-types": (t) => {
      const T = ["負荷", "ストレス", "スパイク", "耐久", "容量", "拡張性"];
      const shape = { "負荷": [2, 4, 5, 5, 5, 5, 5, 5], "ストレス": [2, 4, 6, 8, 10, 12, 14, 5], "スパイク": [1, 1, 14, 14, 14, 1, 1, 1], "耐久": [4, 4, 4, 4, 4, 4, 4, 4], "容量": [2, 2, 2, 2, 2, 2, 2, 2], "拡張性": [3, 3, 6, 6, 9, 9, 12, 12] };
      const W = [
        ["10時の受付開始に、申し込みが殺到する", "スパイク", "増えた瞬間に、エラーが出ました。サーバーが自動で増えるのは、3分後でした"],
        ["夜間も止めず、再起動は月に1度だけ", "耐久", "12時間で、メモリが41%から85%まで増えました。人数は変えていません"],
        ["3年後には、予約が100万件になる", "容量", "一覧の最後のページだけが、5.9秒かかりました"],
        ["話題になって、予想の何倍も来るかもしれない", "ストレス", "100人を超えると、急に遅くなりました。50人に戻すと、元に戻りました"]
      ];
      t.p("4つの心配ごとがあります。それぞれに合う種類のテストを選んで、測ってください。棒の高さは、同時に使う人数の変え方を表します。");
      t.form([["w", "心配なこと", W.map((w) => w[0])], ["k", "テストの種類", T]], "測る", (v) => {
        const i = W.findIndex((w) => w[0] === v.w), hit = W[i][1] === v.k;
        bars.textContent = "";
        shape[v.k].forEach((h) => { el(bars, "i").style.height = h * 7 + "%"; });
        bars.setAttribute("aria-label", v.k + "テストの、人数の変え方：" + shape[v.k].map((h) => h * 10 + "人").join("、"));
        if (hit) { t.say(W[i][2], v.k + "テストで、心配していたことが見つかりました。", "bug"); goals.hit(i); }
        else t.say("問題は見つかりませんでした", v.k + "テストの人数の変え方では、この心配ごとは起きません。" + ["一気に増やす", "普段の量を、長く続ける", "人数ではなく、データを増やす", "限界を超えるまで、増やす"][i] + "種類を選びましょう。");
      });
      t.say("心配ごとと種類を選んでください");
      const bars = el(t.root, "div", "try-bars");
      bars.setAttribute("role", "img");
      bars.setAttribute("aria-label", "人数の変え方が、ここに出ます");
      const goals = t.goals("確かめた心配ごと", W.map((w) => w[0]), "4つとも、ふつうの負荷テストだけでは見つかりません。心配ごとから種類を選ぶと、必要なものだけを行えます。");
    },

    "property-based-testing": (t) => {
      const A = (x, n) => { const b = Math.floor(x / n); return [b + (x - b * n)].concat(Array(n - 1).fill(b)); };
      const B = (x, n) => Array(n).fill(Math.round(x / n));
      const C = (x, n) => { const b = Math.floor(x / n), r = x - b * n; return Array.from({ length: n }, (_, i) => b + (i < r ? 1 : 0)); };
      const PROG = { "プログラムA": A, "プログラムB": B, "プログラムC": C };
      const PROP = {
        "合計が、元の料金と同じ": (x, n, f) => f(x, n).reduce((p, q) => p + q, 0) === x,
        "多い人と少ない人の差は、1円まで": (x, n, f) => { const v = f(x, n); return Math.max(...v) - Math.min(...v) <= 1; }
      };
      const name = Object.keys(PROP), clean = new Set(), yenList = (v) => v.map((a) => a.toLocaleString("ja-JP")).join("、") + "円";
      t.p("料金を参加者で割り勘にします。端数は、先頭の人から1円ずつ多く払う決まりです。3つのプログラムのうち、2つに誤りがあります。性質を選ぶと、機械が1,000組の料金と人数を作り、破れる組を探します。");
      t.form([["p", "試すプログラム", Object.keys(PROG)], ["q", "確かめる性質", name]], "1,000組で試す", ({ p, q }) => {
        const f = PROG[p], ok = (x, n) => PROP[q](x, n, f);
        let hit = null;
        for (let i = 0; i < 1000 && !hit; i++) {
          const x = Math.floor(Math.random() * 100001), n = 1 + Math.floor(Math.random() * 12);
          if (!ok(x, n)) hit = [x, n];
        }
        if (!hit) {
          clean.add(p + q);
          log([p, q, "なし", "－"]);
          t.say("1,000組とも、性質が成り立ちました", p === "プログラムC" ? "もう1つの性質も確かめてください。" : "まだ正しいとは言えません。もう1つの性質でも試してみましょう。", "ok");
          if (name.every((k) => clean.has("プログラムC" + k))) goals.hit(2);
          return;
        }
        let small = null;
        for (let sum = 1; !small; sum++) for (let n = 1; n <= Math.min(sum, 12) && !small; n++) if (!ok(sum - n, n)) small = [sum - n, n];
        log([p, q, hit[0].toLocaleString("ja-JP") + "円を" + hit[1] + "人", small[0] + "円を" + small[1] + "人 → " + yenList(f(...small))], [2, 3]);
        t.say("性質が破れる組を見つけました", "そのままでは理由が分かりにくいので、小さくしました。" + small[0] + "円を" + small[1] + "人で分けると、" + yenList(f(...small)) + "。" + (p === "プログラムA" ? "端数を、先頭の1人が全部払っています。" : "1人分を四捨五入しているので、合計が合いません。"), "bug");
        goals.hit(p === "プログラムA" ? 0 : 1);
      });
      t.say("プログラムと性質を選んで、試してください");
      const goals = t.goals("すること", ["プログラムAの誤りを見つける", "プログラムBの誤りを見つける", "プログラムCを、2つの性質で確かめる"], "Aは合計だけ、Bは差だけを確かめても見つかりません。性質は、1つでは足りないことがあります。");
      const log = t.log(["プログラム", "性質", "見つかった組", "小さくした組"]);
    },

    "random-testing": (t) => {
      const fee = (m) => { const b = Math.floor(m / 15) * 250; return m >= 300 ? Math.floor(b * 9 / 10) : b; }, seen = {};
      const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
      t.p("料金は「15分ごとに250円、5時間以上なら1割引」。くじで2つの時間を選び、「長く借りたら、料金は同じか高くなる」という決まりが破れる組を探します。種（シード）と回数を変えて、試してください。");
      t.form([["s", "種", { num: [1, 9999], v: 1 }], ["n", "回数", ["10", "100", "1000"]]], "くじを引く", ({ s, n }) => {
        const r = rng(s), key = s + "/" + n, time = (m) => Math.floor(m / 60) + "時間" + (m % 60 ? m % 60 + "分" : "");
        let bad = 0, first = "";
        for (let i = 0; i < Number(n); i++) {
          const x = [0, 0].map(() => 15 * (1 + Math.floor(r() * 32))).sort((p, q) => p - q);
          if (fee(x[0]) > fee(x[1])) { bad++; first = first || time(x[0]) + "は" + yen(fee(x[0])) + "、" + time(x[1]) + "は" + yen(fee(x[1])); }
        }
        const again = seen[key] !== undefined;
        log([s, n + "回", bad + "組", first || "－"], bad ? [2, 3] : []);
        if (bad) goals.hit(0);
        if (again && bad) goals.hit(1);
        if (Object.keys(seen).some((k) => k.split("/")[0] !== String(s))) goals.hit(2);
        seen[key] = bad;
        if (again) t.say("前と同じ結果になりました", "同じ種なら、同じくじを引けます。だから、見つけた問題をもう一度起こせます。", "ok");
        else if (bad) t.say("決まりを破る組が、" + bad + "組見つかりました", "最初の1組は、" + first + "です。長く借りたほうが、安くなっています。", "bug");
        else t.say("見つかりませんでした", "問題がないとは言えません。回数を増やすか、種を変えてみましょう。");
      });
      t.say("種と回数を選んで、くじを引いてください");
      const goals = t.goals("すること", ["決まりを破る組を見つける", "見つけた後、同じ種と回数でもう一度起こす", "違う種でも試す"], "プログラムは仕様どおりなので、見つけたのは仕様の問題です。種を記録しておけば、担当者の前でも同じ結果を見せられます。");
      const log = t.log(["種", "回数", "破れた組", "最初の1組"]);
    },

    "statistical-testing": (t) => {
      const FLOW = { "一覧": [["検索", 50], ["予約", 30], ["終了", 20]], "検索": [["予約", 60], ["一覧", 40]], "予約": [["一覧", 70], ["終了", 30]] };
      t.p("使われ方の割合のとおりに、操作の列をくじで作って実行します。どれも失敗しなかったとき、「失敗の割合は、おそらくこれより小さい」と言える値を見て、目標に足りる件数を探してください。");
      const ok = new Set(), ng = new Set();
      t.form([["n", "実行する件数", { num: [1, 5000], v: 30 }]], "作って、実行する", ({ n }) => {
        let ex = "", go = { "一覧": 0, all: 0 };
        for (let i = 0; i < n; i++) {
          const s = ["一覧"];
          while (s[s.length - 1] !== "終了") {
            const now = s[s.length - 1];
            let r = Math.random() * 100;
            const to = FLOW[now].find((f) => (r -= f[1]) < 0) || FLOW[now][0];
            if (now === "一覧") { go.all++; if (to[0] === "検索") go["一覧"]++; }
            s.push(to[0]);
          }
          if (!ex || (s.length > 3 && s.length < 7 && ex.length < 12)) ex = s.join(" → ");
        }
        const up = (1 - Math.pow(0.05, 1 / n)) * 100;
        log([n + "件", ex, Math.round(go["一覧"] / go.all * 100) + "%", "0件", up.toFixed(2) + "%"]);
        (up < 1 ? ok : ng).add(n);
        if (up < 5) goals.hit(0);
        if (up < 1) goals.hit(1);
        const min = Math.min(...ok), max = Math.max(...ng);
        if (min - max <= 20) goals.hit(2);
        t.say(n + "件とも成功しました。失敗の割合は、おそらく" + up.toFixed(2) + "%より小さいです", up >= 1 ? "1%より小さいと言うには、まだ件数が足りません。" : min - max <= 20 ? "およそ300件が、1%の境目です。" : "1%より小さいと言えます。もっと少ない件数でも言えるでしょうか。", up < 1 ? "ok" : "");
      });
      t.say("件数を入れて、実行してください");
      const goals = t.goals("すること", ["「5%より小さい」と言える件数にする", "「1%より小さい」と言える件数にする", "1%の境目を、20件以内の幅まで絞る"], "1%なら、およそ300件が要ります。「3 ÷ 件数」で暗算できます。全部成功しても「失敗は0%」とは言えません。");
      const log = t.log(["件数", "作った列の例", "一覧から検索へ進んだ割合（決まりは50%）", "失敗", "上の限界"]);
    },

    "timing-testing": (t) => {
      const steps = ["予約を読む", "終了時刻を計算する", "書き込む", "メールを送る"], at = ["0：始まる前", "1：読んだ後", "2：計算の後", "3：書いた後", "4：全部の後"];
      t.p("予約を延長する処理の途中に、取り消しを割り込ませます。割り込む場所を選んで、5か所を全部試してください。取り消したのに予約が復活する、きわどい瞬間が2つあります。");
      t.form([["i", "取り消しが割り込む場所", at]], "動かす", ({ i }) => {
        const k = at.indexOf(i), db = { s: "予約", e: 11 };
        let memo = {}, order = [];
        const cancel = () => { db.s = "取り消し"; order.push("【取り消し】"); };
        steps.forEach((s, n) => { if (n === k) cancel(); order.push(s); if (n === 0) memo = { ...db }; if (n === 1) memo.e++; if (n === 2) Object.assign(db, memo); });
        if (k === 4) cancel();
        const back = db.s === "予約", mail = k === 0 || k === 3;
        log([i, order.join(" → "), db.s], back ? [2] : []);
        if (back) t.say("取り消したのに、予約が復活しました", "読んでおいた古い内容を、全部書き戻したからです。", "bug");
        else t.say("最後の状態は「取り消し」です", k === 0 ? "状態は正しいです。ただし、取り消した予約に「延長しました」とメールが届きます。これも誤りです。" : mail ? "状態は正しいです。ただし、メールの内容が食い違います。" : "正しい動きです。", mail && k === 0 ? "bug" : "ok");
        goals.hit(k);
      });
      t.say("場所を選んで、動かしてください");
      const goals = t.goals("試した場所", at, "復活するのは「読む」と「書き込む」の間だけです。人の手で試すと、ほとんどが0か4になるので、「たまに起きる」不具合に見えます。");
      const log = t.log(["割り込む場所", "進んだ順番", "最後の状態"]);
    },

    "volume-testing": (t) => {
      const N = ["5,000件", "50,000件", "500,000件"], V = [5000, 50000, 500000], seen = {};
      t.p("5,000人の利用者から、1人分の予約を探します。件数と索引を変えて、調べる行の数を比べてください。公開した直後には気づけない違いが出ます。");
      t.form([["n", "予約の件数", N], ["x", "索引", ["なし", "あり"]]], "検索する", ({ n, x }) => {
        const rows = V[N.indexOf(n)], hit = rows / 5000, look = x === "なし" ? rows : hit;
        seen[x] = (seen[x] || new Set()).add(rows);
        log([n, x, hit + "件", look.toLocaleString("ja-JP") + "行"], look >= 50000 ? [3] : []);
        t.say(look.toLocaleString("ja-JP") + "行を調べました", x === "なし" ? "見つかった" + hit + "件のために、全部の行を見ています。件数が10倍になると、調べる行も10倍です。" : "索引を使って、当てはまる行だけに絞っています。", x === "なし" && look >= 50000 ? "bug" : "ok");
        if (x === "なし" && seen[x].size > 1) goals.hit(0);
        if (x === "あり" && seen[x].size > 1) goals.hit(1);
        if (rows === 500000 && [..."なし,あり".split(",")].every((k) => seen[k] && seen[k].has(rows))) goals.hit(2);
      });
      t.say("件数と索引を選んで、検索してください");
      const goals = t.goals("比べること", ["索引なしで、件数を変えて比べる", "索引ありで、件数を変えて比べる", "500,000件で、索引のありとなしを比べる"], "500,000件では、500,000行と100行の違いになります。5,000件のときはどちらも一瞬なので、少ないデータのテストでは気づけません。");
      const log = t.log(["件数", "索引", "見つかった予約", "調べた行"]);
    }
  };

  function start(root) {
    root.textContent = "";
    root.classList.remove("done");
    const t = kit(root);
    TRIALS[root.dataset.trial](t);
    const again = el(root, "button", "try-reset", "最初からやり直す");
    again.type = "button";
    again.addEventListener("click", () => { start(root); root.querySelector("button, input, select").focus(); });
  }
  document.querySelectorAll("[data-trial]").forEach(start);
})();
