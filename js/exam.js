// =========================================
// COSMOS · 시험지 페이지 (exam.html)
//
// 한 영역의 문제를 시험지 한 장에 모두 보여 주고, 오른쪽 답안지(OMR)와 함께 풉니다.
//   - 영역 탭: EXAM_SETS 목록 (전체 = 모든 묶음을 이어 붙임)
//   - 시간: 문제당 1분, 첫 답을 고르면 시작, 0초가 되면 자동 제출
//   - 제출 → 시험지 위에 채점 표시(O / 빗금), 정답 표시, 오답풀이 · 해설, 점수 도장
//   - 영역마다 푸는 상태가 따로 남아 있어서 탭을 바꿔도 이어서 풀 수 있음
//
// 문제 데이터는 quiz.js의 addQuiz로 등록된 묶음(quizSets)을 그대로 씁니다.
// 새 영역을 시험지에 넣으려면 아래 EXAM_SETS에 한 줄 추가하고 exam.html에 데이터 파일을 불러오세요.
// =========================================

const EXAM_SETS = [
  { key: "solar", name: "태양계" },
  { key: "venus", name: "금성" },
  { key: "home",  name: "우주 종합" },
  { key: "all",   name: "전체" }          // 위 묶음을 모두 합친 시험
];

(function () {
  const $ = id => document.getElementById(id);
  const MARKS = ["①", "②", "③", "④"];
  const SECONDS_PER_QUESTION = 60;
  const PASS_SCORE = 60;

  const el = {
    tabs: $("exam-tabs"), subject: $("paper-subject"), count: $("paper-count"), time: $("paper-time"),
    stamp: $("paper-stamp"), list: $("paper-questions"), paper: $("paper"),
    timer: $("sheet-timer"), status: $("sheet-status"), omr: $("sheet-omr"),
    submit: $("sheet-submit"), reset: $("sheet-reset"), print: $("sheet-print"),
    confirm: $("exam-confirm"), confirmText: $("exam-confirm-text")
  };

  // 영역별 상태
  const exams = {};
  let cur = null;
  let timerId = null;

  function itemsOf(key) {
    if (key !== "all") return quizSets[key] || [];
    return EXAM_SETS.filter(x => x.key !== "all").flatMap(x => quizSets[x.key] || []);
  }

  function newExam(set) {
    const items = itemsOf(set.key);
    return {
      key: set.key, name: set.name, items,
      answers: new Array(items.length).fill(null),
      started: false, submitted: false, auto: false,
      timeLeft: items.length * SECONDS_PER_QUESTION, used: 0
    };
  }

  // ---------- 영역 탭 ----------
  const sets = EXAM_SETS.filter(x => itemsOf(x.key).length);
  sets.forEach(set => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "tab");
    b.dataset.key = set.key;
    b.innerHTML = `<span></span><small></small>`;
    b.firstChild.textContent = set.name;
    b.lastChild.textContent = `${itemsOf(set.key).length}문항`;
    b.addEventListener("click", () => show(set.key));
    el.tabs.appendChild(b);
  });

  function show(key) {
    stopTimer();
    const set = sets.find(x => x.key === key) || sets[0];
    if (!exams[set.key]) exams[set.key] = newExam(set);
    cur = exams[set.key];
    el.tabs.querySelectorAll("button").forEach(b => {
      const on = b.dataset.key === set.key;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    history.replaceState(null, "", "#" + set.key);
    renderPaper();
    if (cur.started && !cur.submitted) startTimer();
  }

  // ---------- 시험지 ----------
  function renderPaper() {
    const s = cur;
    el.subject.textContent = s.name;
    el.count.textContent = s.items.length;
    el.time.textContent = `${s.items.length * SECONDS_PER_QUESTION / 60}분`;
    el.paper.classList.toggle("graded", s.submitted);

    el.list.replaceChildren(...s.items.map((item, i) => {
      const li = document.createElement("li");
      li.className = "pq";
      li.id = `pq-${i}`;
      li.innerHTML = `
        <div class="pq-head"><span class="pq-num"></span><p class="pq-q"></p></div>
        <div class="pq-opts"></div>`;
      li.querySelector(".pq-num").textContent = i + 1;
      li.querySelector(".pq-q").textContent = item.q;
      const opts = li.querySelector(".pq-opts");
      item.options.forEach((text, k) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "pq-opt";
        b.innerHTML = `<span class="mark"></span><span class="txt"></span>`;
        b.firstChild.textContent = MARKS[k];
        b.lastChild.textContent = text;
        b.addEventListener("click", () => choose(i, k));
        opts.appendChild(b);
      });
      return li;
    }));

    buildOmr();
    refresh();
    if (s.submitted) renderGrading();
    else { el.stamp.hidden = true; }
  }

  function choose(i, k) {
    const s = cur;
    if (s.submitted) return;
    s.answers[i] = s.answers[i] === k ? null : k;   // 같은 답을 다시 누르면 지우기
    if (!s.started) { s.started = true; startTimer(); }
    refresh();
  }

  // ---------- 답안지 (OMR) ----------
  function buildOmr() {
    el.omr.replaceChildren(...cur.items.map((_, i) => {
      const row = document.createElement("div");
      row.className = "omr-row";
      const num = document.createElement("button");
      num.type = "button";
      num.className = "omr-num";
      num.textContent = i + 1;
      num.setAttribute("aria-label", `${i + 1}번 문항으로`);
      num.addEventListener("click", () => {
        const target = $(`pq-${i}`);
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.remove("flash");
        void target.offsetWidth;
        target.classList.add("flash");
      });
      row.appendChild(num);
      for (let k = 0; k < 4; k++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "omr-bubble";
        b.textContent = MARKS[k];
        b.setAttribute("aria-label", `${i + 1}번 답 ${k + 1}`);
        b.addEventListener("click", () => choose(i, k));
        row.appendChild(b);
      }
      return row;
    }));
  }

  function refresh() {
    const s = cur;
    el.list.querySelectorAll(".pq").forEach((li, i) => {
      li.classList.toggle("answered", s.answers[i] !== null);
      li.querySelectorAll(".pq-opt").forEach((b, k) => {
        const on = s.answers[i] === k;
        b.classList.toggle("selected", on);
        b.setAttribute("aria-pressed", String(on));
        b.disabled = s.submitted;
      });
    });
    [...el.omr.children].forEach((row, i) => {
      row.querySelectorAll(".omr-bubble").forEach((b, k) => {
        b.classList.toggle("filled", s.answers[i] === k);
        b.disabled = s.submitted;
      });
    });
    const left = s.answers.filter(a => a === null).length;
    if (s.submitted) {
      const correct = s.items.filter((it, i) => s.answers[i] === it.answer).length;
      el.status.textContent = `채점 완료 · ${s.items.length}문항 중 ${correct}개 정답`;
    } else {
      el.status.textContent = s.started ? `안 푼 문제 ${left}개` : `첫 답을 고르면 시간이 시작돼요`;
    }
    el.status.classList.toggle("done", left === 0 || s.submitted);
    el.submit.disabled = s.submitted;
    updateTimer();
  }

  // ---------- 남은 시간 ----------
  function startTimer() {
    stopTimer();
    let last = performance.now();
    timerId = setInterval(() => {
      const now = performance.now();
      const d = (now - last) / 1000;
      last = now;
      cur.timeLeft -= d;
      cur.used += d;
      if (cur.timeLeft <= 0) {
        cur.timeLeft = 0;
        submit(true);
        return;
      }
      updateTimer();
    }, 250);
  }
  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }
  const mmss = sec => {
    sec = Math.max(0, Math.ceil(sec));
    return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  };
  function updateTimer() {
    el.timer.textContent = mmss(cur.timeLeft);
    el.timer.classList.toggle("warn", cur.started && !cur.submitted && cur.timeLeft <= 60);
  }

  // ---------- 제출 · 채점 ----------
  function askSubmit() {
    const n = cur.answers.filter(a => a === null).length;
    el.confirmText.textContent = n
      ? `안 푼 문제가 ${n}개 있어요. 그래도 제출할까요?`
      : "답안을 제출할까요? 제출하면 답을 바꿀 수 없어요.";
    el.confirm.hidden = false;
    $("exam-confirm-yes").focus();
  }

  function submit(auto) {
    const s = cur;
    if (s.submitted) return;
    s.submitted = true;
    s.auto = auto;
    stopTimer();
    el.confirm.hidden = true;
    el.paper.classList.add("graded");
    refresh();
    renderGrading();
    el.paper.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderGrading() {
    const s = cur;
    const total = s.items.length;
    let correct = 0;

    el.list.querySelectorAll(".pq").forEach((li, i) => {
      const item = s.items[i], mine = s.answers[i], ok = mine === item.answer;
      if (ok) correct++;
      li.classList.add(ok ? "ok" : "x");

      const grade = document.createElement("span");
      grade.className = "pq-grade";
      grade.setAttribute("aria-label", ok ? "정답" : "오답");
      li.querySelector(".pq-head").appendChild(grade);

      li.querySelectorAll(".pq-opt").forEach((b, k) => {
        if (k === item.answer) b.classList.add("answer");
        if (k === mine && !ok) b.classList.add("mine-wrong");
      });

      const note = document.createElement("div");
      note.className = "pq-note";
      if (!ok) {
        const mineText = mine === null ? "미응답" : `${MARKS[mine]} ${item.options[mine]}`;
        note.innerHTML = `<div class="row"><span class="label">내 답</span><span class="val mine"></span>
          <span class="label">정답</span><span class="val right"></span></div>`;
        note.querySelector(".mine").textContent = mineText;
        note.querySelector(".right").textContent = `${MARKS[item.answer]} ${item.options[item.answer]}`;
        if (item.wrongNote) {
          const why = document.createElement("p");
          why.className = "why";
          why.innerHTML = `<b>왜 틀렸을까?</b> <span></span>`;
          why.lastChild.textContent = item.wrongNote;
          note.appendChild(why);
        }
      }
      const ex = document.createElement("p");
      ex.className = "explain";
      ex.innerHTML = `<b>해설</b> <span></span>`;
      ex.lastChild.textContent = item.explain;
      note.appendChild(ex);
      li.appendChild(note);
    });

    // OMR 위에도 O / X
    [...el.omr.children].forEach((row, i) => {
      row.classList.toggle("ok", s.answers[i] === s.items[i].answer);
      row.classList.toggle("x", s.answers[i] !== s.items[i].answer);
    });

    const score = Math.round((correct / total) * 100);
    const pass = score >= PASS_SCORE;
    const used = Math.round(s.used);
    el.stamp.hidden = false;
    el.stamp.className = "paper-stamp " + (pass ? "pass" : "fail");
    el.stamp.innerHTML = `<strong></strong><span class="unit">점</span><span class="verdict"></span><span class="meta"></span>`;
    el.stamp.querySelector("strong").textContent = score;
    el.stamp.querySelector(".verdict").textContent = pass ? "합격" : "불합격";
    el.stamp.querySelector(".meta").textContent =
      `${correct}/${total} · ${Math.floor(used / 60)}분 ${used % 60}초${s.auto ? " · 시간 종료" : ""}`;
  }

  // ---------- 버튼 ----------
  el.submit.addEventListener("click", askSubmit);
  $("exam-confirm-no").addEventListener("click", () => { el.confirm.hidden = true; });
  $("exam-confirm-yes").addEventListener("click", () => submit(false));
  el.confirm.addEventListener("click", e => { if (e.target === el.confirm) el.confirm.hidden = true; });
  document.addEventListener("keydown", e => { if (e.key === "Escape") el.confirm.hidden = true; });

  el.reset.addEventListener("click", () => {
    stopTimer();
    const set = sets.find(x => x.key === cur.key);
    exams[set.key] = newExam(set);
    show(set.key);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  el.print.addEventListener("click", () => window.print());

  // 시작: 주소의 #영역 (예: exam.html#venus), 없으면 첫 영역
  if (sets.length) show(location.hash.slice(1));
})();
