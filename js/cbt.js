// =========================================
// COSMOS · CBT 모의고사 검사창 (오른쪽 사이드바)
//
// 시험장 컴퓨터 시험(CBT)처럼 동작합니다.
//   - 제한 시간: 문제당 1분, 남은 1분부터 빨갛게 깜빡임, 0초가 되면 자동 제출
//   - 글자 크기 3단계, 안 푼 문제 수 표시
//   - 답은 제출 전까지 몇 번이든 바꿀 수 있음 (자동으로 넘어가지 않음)
//   - 답안 표기란(OMR)에서 바로 표기하거나 문제로 이동
//   - 제출 확인 → 채점: 100점 환산, 60점 이상 합격, 정오표, 오답풀이
//   - 키보드: 1~4 답 고르기, ← → 문제 이동
//
// 문제 데이터는 quiz.js의 addQuiz로 등록된 묶음(quizSets)을 그대로 씁니다.
// 사용: CBT.open("solar", "태양계");   CBT.close();
// =========================================

const CBT = (function () {
  const $ = id => document.getElementById(id);
  const root = $("cbt");
  if (!root) return { open() {}, close() {} };

  const el = {
    title: $("cbt-title"), timer: $("cbt-timer"), left: $("cbt-left"),
    exam: $("cbt-exam"), result: $("cbt-result"),
    qNum: $("cbt-q-num"), q: $("cbt-q"), opts: $("cbt-opts"),
    pos: $("cbt-pos"), prev: $("cbt-prev"), next: $("cbt-next"),
    omr: $("cbt-omr"), submit: $("cbt-submit"),
    confirm: $("cbt-confirm"), confirmText: $("cbt-confirm-text")
  };
  const MARKS = ["①", "②", "③", "④"];
  const SECONDS_PER_QUESTION = 60;
  const PASS_SCORE = 60;

  let s = null;          // 지금 시험 상태
  let timerId = null;

  // ---------- 시험 시작 / 열기 / 닫기 ----------
  function newExam(set, title) {
    const items = quizSets[set] || [];
    s = {
      set, title, items,
      answers: new Array(items.length).fill(null),
      current: 0, submitted: false, auto: false,
      timeLeft: items.length * SECONDS_PER_QUESTION, used: 0, reviewAt: 0
    };
    el.exam.hidden = false;
    el.result.hidden = true;
    el.confirm.hidden = true;
    buildOmr();
    renderQuestion();
    updateLeft();
    updateTimer();
  }

  function open(set, title) {
    if (!quizSets[set] || !quizSets[set].length) return;
    if (!s || s.set !== set) newExam(set, title);
    el.title.textContent = `${title} 모의고사`;
    root.hidden = false;
    if (!s.submitted) startTimer();
  }

  function close() {
    root.hidden = true;
    stopTimer();                       // 닫아 둔 동안은 시간이 멈춤
  }

  // ---------- 남은 시간 ----------
  function startTimer() {
    stopTimer();
    let last = performance.now();
    timerId = setInterval(() => {
      const now = performance.now();
      const d = (now - last) / 1000;
      last = now;
      s.timeLeft -= d;
      s.used += d;
      if (s.timeLeft <= 0) {
        s.timeLeft = 0;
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
    el.timer.textContent = mmss(s.timeLeft);
    el.timer.classList.toggle("warn", !s.submitted && s.timeLeft <= 60);
  }
  function updateLeft() {
    const n = s.answers.filter(a => a === null).length;
    el.left.textContent = s.submitted ? "채점 완료" : `안 푼 문제 ${n}개`;
    el.left.classList.toggle("done", n === 0 || s.submitted);
  }

  // ---------- 문제 화면 ----------
  function renderQuestion() {
    const i = s.current, item = s.items[i];
    el.qNum.textContent = `문제 ${i + 1}`;
    el.q.textContent = item.q;
    el.opts.replaceChildren(...item.options.map((text, k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cbt-opt" + (s.answers[i] === k ? " selected" : "");
      b.setAttribute("aria-pressed", String(s.answers[i] === k));
      b.innerHTML = `<span class="mark"></span><span class="txt"></span>`;
      b.firstChild.textContent = MARKS[k];
      b.lastChild.textContent = text;
      b.addEventListener("click", () => choose(i, k));
      return b;
    }));
    el.pos.textContent = `${i + 1} / ${s.items.length}`;
    el.prev.disabled = i === 0;
    el.next.disabled = i === s.items.length - 1;
    refreshOmr();
  }

  function choose(i, k) {
    if (s.submitted) return;
    s.answers[i] = k;
    s.current = i;
    renderQuestion();
    updateLeft();
  }

  function go(i) {
    if (!s || i < 0 || i >= s.items.length) return;
    s.current = i;
    renderQuestion();
  }

  // ---------- 답안 표기란 (OMR) ----------
  function buildOmr() {
    el.omr.replaceChildren(...s.items.map((_, i) => {
      const row = document.createElement("div");
      row.className = "omr-row";
      const num = document.createElement("button");
      num.type = "button";
      num.className = "omr-num";
      num.textContent = i + 1;
      num.setAttribute("aria-label", `${i + 1}번 문제로`);
      num.addEventListener("click", () => go(i));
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
  function refreshOmr() {
    [...el.omr.children].forEach((row, i) => {
      row.classList.toggle("current", i === s.current);
      row.querySelectorAll(".omr-bubble").forEach((b, k) => b.classList.toggle("filled", s.answers[i] === k));
    });
  }

  // ---------- 제출 ----------
  function askSubmit() {
    const n = s.answers.filter(a => a === null).length;
    el.confirmText.textContent = n
      ? `안 푼 문제가 ${n}개 있어요. 그래도 제출할까요?`
      : "답안을 제출할까요? 제출하면 답을 바꿀 수 없어요.";
    el.confirm.hidden = false;
    $("cbt-confirm-yes").focus();
  }

  function submit(auto) {
    if (s.submitted) return;
    s.submitted = true;
    s.auto = auto;
    stopTimer();
    el.confirm.hidden = true;
    updateTimer();
    updateLeft();
    renderResult();
  }

  // ---------- 결과 ----------
  function renderResult() {
    const total = s.items.length;
    const okList = s.items.map((it, i) => s.answers[i] === it.answer);
    const correct = okList.filter(Boolean).length;
    const score = Math.round((correct / total) * 100);
    const pass = score >= PASS_SCORE;
    const wrongIdx = okList.map((ok, i) => (ok ? -1 : i)).filter(i => i >= 0);
    const usedSec = Math.round(s.used);

    el.exam.hidden = true;
    el.result.hidden = false;
    el.result.innerHTML = `
      <div class="cbt-score">
        <div class="big"><strong></strong><span>점</span></div>
        <div>
          <span class="badge"></span>
          <div class="sub"></div>
        </div>
      </div>
      <p class="cbt-auto" hidden>시간이 끝나 자동으로 제출되었어요.</p>
      <div class="cbt-sheet-title">정오표 · 틀린 번호를 누르면 오답풀이로</div>
      <div class="cbt-sheet"></div>
      <div class="cbt-review"></div>
      <div class="cbt-result-actions">
        <button type="button" class="cbt-btn primary" data-act="retry">다시 응시</button>
        <button type="button" class="cbt-btn" data-act="close">닫기</button>
      </div>`;

    el.result.querySelector(".big strong").textContent = score;
    const badge = el.result.querySelector(".badge");
    badge.textContent = pass ? "합격" : "불합격";
    badge.classList.add(pass ? "pass" : "fail");
    el.result.querySelector(".sub").textContent =
      `${total}문제 중 ${correct}개 정답 · 걸린 시간 ${Math.floor(usedSec / 60)}분 ${usedSec % 60}초 · 합격 기준 ${PASS_SCORE}점`;
    el.result.querySelector(".cbt-auto").hidden = !s.auto;

    // 정오표
    const sheet = el.result.querySelector(".cbt-sheet");
    const cells = okList.map((ok, i) => {
      const c = document.createElement(ok ? "div" : "button");
      if (!ok) c.type = "button";
      c.className = "cbt-cell " + (ok ? "ok" : "x");
      c.innerHTML = `<span></span><b>${ok ? "O" : "X"}</b>`;
      c.firstChild.textContent = i + 1;
      if (!ok) c.addEventListener("click", () => showReview(wrongIdx.indexOf(i)));
      sheet.appendChild(c);
      return c;
    });

    // 오답풀이 (한 장씩)
    const review = el.result.querySelector(".cbt-review");
    function showReview(n) {
      if (!wrongIdx.length) return;
      n = Math.max(0, Math.min(wrongIdx.length - 1, n));
      s.reviewAt = n;
      const i = wrongIdx[n], item = s.items[i], mine = s.answers[i];
      review.innerHTML = `
        <div class="cbt-review-head">
          <span>오답풀이 · ${wrongIdx.length}문제</span>
          <span class="cbt-pager">
            <button type="button" class="cbt-btn" data-move="-1" aria-label="이전 오답">‹</button>
            <span>${n + 1} / ${wrongIdx.length}</span>
            <button type="button" class="cbt-btn" data-move="1" aria-label="다음 오답">›</button>
          </span>
        </div>
        <div class="cbt-review-item">
          <div class="rq"><b>Q${i + 1}</b><span class="t"></span></div>
          <div class="row mine"><span class="label">내 답</span><span class="val"></span></div>
          <div class="row answer"><span class="label">정답</span><span class="val"></span></div>
          <div class="block why"><div class="label">왜 틀렸을까?</div><p></p></div>
          <div class="block explain"><div class="label">해설</div><p></p></div>
        </div>`;
      review.querySelector(".rq .t").textContent = item.q;
      const mineEl = review.querySelector(".mine .val");
      if (mine === null) mineEl.textContent = "미응답";
      else { mineEl.textContent = `${MARKS[mine]} ${item.options[mine]}`; mineEl.classList.add("struck"); }
      review.querySelector(".answer .val").textContent = `${MARKS[item.answer]} ${item.options[item.answer]}`;
      if (item.wrongNote) review.querySelector(".why p").textContent = item.wrongNote;
      else review.querySelector(".why").remove();
      review.querySelector(".explain p").textContent = item.explain;

      const [prevB, nextB] = review.querySelectorAll("[data-move]");
      prevB.disabled = n === 0;
      nextB.disabled = n === wrongIdx.length - 1;
      prevB.addEventListener("click", () => showReview(n - 1));
      nextB.addEventListener("click", () => showReview(n + 1));
      cells.forEach((c, k) => c.classList.toggle("viewing", k === i));
    }
    if (wrongIdx.length) showReview(0);
    else review.innerHTML = `<div class="cbt-perfect">모든 문제를 맞혔어요! 🚀</div>`;

    el.result.querySelector('[data-act="retry"]').addEventListener("click", () => {
      newExam(s.set, s.title);
      startTimer();
    });
    el.result.querySelector('[data-act="close"]').addEventListener("click", close);
  }

  // ---------- 버튼 · 키보드 ----------
  $("cbt-close").addEventListener("click", close);
  el.prev.addEventListener("click", () => go(s.current - 1));
  el.next.addEventListener("click", () => go(s.current + 1));
  el.submit.addEventListener("click", askSubmit);
  $("cbt-confirm-no").addEventListener("click", () => { el.confirm.hidden = true; });
  $("cbt-confirm-yes").addEventListener("click", () => submit(false));

  root.querySelectorAll("[data-font]").forEach(btn => {
    btn.addEventListener("click", () => {
      root.style.setProperty("--cbt-font", btn.dataset.font);
      root.querySelectorAll("[data-font]").forEach(b => b.classList.toggle("on", b === btn));
    });
  });

  document.addEventListener("keydown", e => {
    if (root.hidden || !s || s.submitted || !el.confirm.hidden) return;
    if (e.target.closest && e.target.closest("input, textarea, select")) return;
    if (["1", "2", "3", "4"].includes(e.key)) choose(s.current, Number(e.key) - 1);
    else if (e.key === "ArrowLeft") go(s.current - 1);
    else if (e.key === "ArrowRight") go(s.current + 1);
  });

  return { open, close };
})();
