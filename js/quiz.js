// =========================================
// COSMOS · 문제 카드 동작 (모든 페이지 공통)
//
// 문제 데이터는 data/*.csv → 문제변환.bat → js/data/*.js 로 만들어지고,
// 각 파일이 묶음(세트) 이름을 붙여 등록합니다.
//   addQuiz("venus", [ {...}, {...} ]);
//
// 불러오는 순서: quiz.js → 데이터 파일 → (팝업이면) modal.js
//
// 보여 주는 방식 (#quiz-list의 data-mode)
//   - 목록형 (기본): 문제를 위아래로 모두 나열 → 홈 사이드바
//   - 슬라이드형 (data-mode="slide"): 한 번에 한 문제, 풀면 "다음"으로 넘김 → 팝업
//
// 보여 주는 방법
//   - 사이드바: <div id="quiz-list" data-quiz="home"> → 페이지가 열리면 바로 표시
//   - 팝업: 카드에 data-quiz="venus" → 팝업을 열 때 그 묶음을 표시 (modal.js)
// 묶음마다 푼 기록, 점수, 보고 있던 문제 위치를 따로 기억합니다.
// =========================================

const quizSets = {};   // 묶음 이름 → 문제 목록
const quizState = {};  // 묶음 이름 → { cards, results, solved, correct, index, onAnswer }

function addQuiz(name, items) {
  quizSets[name] = items;
}

function buildQuizCards(name) {
  const state = { cards: [], results: [], choices: [], solved: 0, correct: 0, index: 0, onAnswer: null };

  quizSets[name].forEach((item, i) => {
    const card = document.createElement("div");
    card.className = "quiz";
    card.innerHTML = `
      <div class="num">Q${i + 1}</div>
      <div class="q"></div>
      <div class="opts"></div>
      <div class="explain"></div>`;
    card.querySelector(".q").textContent = item.q;
    card.querySelector(".explain").textContent = item.explain;

    const opts = card.querySelector(".opts");
    item.options.forEach((text, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = text;
      btn.addEventListener("click", () => {
        const buttons = opts.querySelectorAll("button");
        buttons.forEach(b => b.disabled = true);
        buttons[item.answer].classList.add("correct");
        const isCorrect = idx === item.answer;
        if (!isCorrect) btn.classList.add("wrong");
        else state.correct++;
        state.solved++;
        state.results[i] = isCorrect;
        state.choices[i] = idx;
        card.classList.add("done");
        updateScore(state);
        if (state.onAnswer) state.onAnswer(i);
      });
      opts.appendChild(btn);
    });

    state.cards.push(card);
  });

  return state;
}

function updateScore(state) {
  const scoreEl = document.getElementById("score");
  if (scoreEl) scoreEl.textContent = `${state.correct} / ${state.solved}`;
}

// 묶음 하나를 #quiz-list에 표시합니다. title이 있으면 #quiz-title도 바꿉니다.
function renderQuiz(name, title) {
  const list = document.getElementById("quiz-list");
  if (!list || !quizSets[name]) return;

  if (!quizState[name]) quizState[name] = buildQuizCards(name);
  const state = quizState[name];

  if (list.dataset.mode === "slide") renderSlide(list, name, state);
  else {
    state.onAnswer = null;
    list.replaceChildren(...state.cards);
    list.scrollTop = 0;
  }
  updateScore(state);

  const titleEl = document.getElementById("quiz-title");
  if (titleEl && title) titleEl.textContent = title;
}

// ---------- 슬라이드형 ----------
function renderSlide(list, name, state) {
  const total = state.cards.length;

  const stage = document.createElement("div");
  stage.className = "slide-stage";

  const nav = document.createElement("div");
  nav.className = "slide-nav";
  nav.innerHTML = `
    <button type="button" class="slide-btn prev">← 이전</button>
    <div class="slide-progress">
      <div class="slide-dots"></div>
      <div class="slide-count"></div>
    </div>
    <button type="button" class="slide-btn next">다음 →</button>`;

  const prevBtn = nav.querySelector(".prev");
  const nextBtn = nav.querySelector(".next");
  const dotsEl = nav.querySelector(".slide-dots");
  const countEl = nav.querySelector(".slide-count");

  const dots = state.cards.map((_, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "slide-dot";
    dot.setAttribute("aria-label", `${i + 1}번 문제로`);
    // 이미 푼 문제나 지금까지 온 문제까지만 점으로 이동 가능
    dot.addEventListener("click", () => {
      if (i <= furthestReachable()) show(i);
    });
    dotsEl.appendChild(dot);
    return dot;
  });

  // 앞 문제를 모두 풀어야 다음 문제로 갈 수 있습니다.
  function furthestReachable() {
    let i = 0;
    while (i < total - 1 && state.results[i] !== undefined) i++;
    return i;
  }

  function refreshNav() {
    const i = state.index;
    const onResult = i === total;
    prevBtn.disabled = i === 0;
    nextBtn.disabled = !onResult && state.results[i] === undefined;
    nextBtn.classList.toggle("retry", onResult);
    nextBtn.textContent = onResult ? "다시 풀기 ↺" : i === total - 1 ? "결과 보기 →" : "다음 →";
    countEl.textContent = onResult ? "결과" : `${i + 1} / ${total}`;
    dots.forEach((dot, d) => {
      dot.classList.toggle("current", d === i);
      dot.classList.toggle("correct", state.results[d] === true);
      dot.classList.toggle("wrong", state.results[d] === false);
    });
  }

  function show(i, dir = 1) {
    state.index = i;
    const view = i === total ? buildResult() : state.cards[i];
    view.classList.remove("slide-in-next", "slide-in-prev");
    void view.offsetWidth;                                   // 애니메이션 다시 시작
    view.classList.add(dir >= 0 ? "slide-in-next" : "slide-in-prev");
    stage.replaceChildren(view);
    const scroller = list.closest(".modal-body");
    if (scroller) scroller.scrollTop = 0;
    refreshNav();
    const focusTarget = i === total ? nextBtn : view.querySelector(".opts button:not(:disabled)") || nextBtn;
    focusTarget?.focus({ preventScroll: true });
  }

  function buildResult() {
    const rate = Math.round((state.correct / total) * 100);
    const msg =
      rate === 100 ? "완벽해요! 우주 박사네요 🚀" :
      rate >= 70  ? "잘했어요! 조금만 더 하면 만점이에요 ⭐" :
      rate >= 40  ? "좋아요! 틀린 문제를 다시 살펴봐요 🔭" :
                    "괜찮아요, 본문을 읽고 다시 도전해 봐요 🌙";
    const box = document.createElement("div");
    box.className = "quiz quiz-result";
    box.innerHTML = `
      <div class="result-top">
        <div class="result-score"><strong></strong> / ${total}</div>
        <div>
          <div class="num">RESULT</div>
          <p class="result-msg"></p>
        </div>
      </div>`;
    box.querySelector("strong").textContent = state.correct;
    box.querySelector(".result-msg").textContent = msg;
    box.appendChild(buildReview());
    return box;
  }

  // 오답풀이: 틀린 문제마다 내가 고른 답, 정답, 틀린 이유, 해설
  function buildReview() {
    const review = document.createElement("div");
    review.className = "review";

    const wrongIdx = state.results
      .map((ok, i) => (ok === false ? i : -1))
      .filter(i => i >= 0);

    const head = document.createElement("div");
    head.className = "review-head";
    const headText = document.createElement("span");
    headText.textContent = wrongIdx.length ? `오답풀이 · ${wrongIdx.length}문제` : "틀린 문제가 없어요";
    head.appendChild(headText);
    review.appendChild(head);

    // 오답도 한 문제씩 넘겨 봅니다 (휠 스크롤 없이)
    const items = [];
    let current = 0;
    let pager = null;
    if (wrongIdx.length > 1) {
      pager = document.createElement("div");
      pager.className = "review-pager";
      pager.innerHTML = `
        <button type="button" class="review-prev" aria-label="이전 오답">‹</button>
        <span class="review-count"></span>
        <button type="button" class="review-next" aria-label="다음 오답">›</button>`;
      pager.querySelector(".review-prev").addEventListener("click", () => showItem(current - 1));
      pager.querySelector(".review-next").addEventListener("click", () => showItem(current + 1));
      head.appendChild(pager);
    }
    function showItem(n) {
      if (n < 0 || n >= items.length) return;
      current = n;
      items.forEach((el, k) => { el.hidden = k !== n; });
      if (pager) {
        pager.querySelector(".review-count").textContent = `${n + 1} / ${items.length}`;
        pager.querySelector(".review-prev").disabled = n === 0;
        pager.querySelector(".review-next").disabled = n === items.length - 1;
      }
    }

    wrongIdx.forEach(i => {
      const item = quizSets[name][i];
      const el = document.createElement("div");
      el.className = "review-item";
      el.innerHTML = `
        <div class="review-q"><span class="review-num">Q${i + 1}</span><span class="text"></span></div>
        <div class="review-row mine"><span class="label">내가 고른 답</span><span class="val"></span></div>
        <div class="review-row answer"><span class="label">정답</span><span class="val"></span></div>
        <div class="review-why"><div class="label">왜 틀렸을까?</div><p></p></div>
        <div class="review-explain"><div class="label">해설</div><p></p></div>`;
      el.querySelector(".review-q .text").textContent = item.q;
      el.querySelector(".mine .val").textContent = item.options[state.choices[i]];
      el.querySelector(".answer .val").textContent = item.options[item.answer];
      el.querySelector(".review-explain p").textContent = item.explain;
      if (item.wrongNote) el.querySelector(".review-why p").textContent = item.wrongNote;
      else el.querySelector(".review-why").remove();
      review.appendChild(el);
      items.push(el);
    });

    if (items.length) showItem(0);
    return review;
  }

  prevBtn.addEventListener("click", () => { if (state.index > 0) show(state.index - 1, -1); });
  nextBtn.addEventListener("click", () => {
    if (nextBtn.disabled) return;
    if (state.index === total) {            // 결과 화면: 처음부터 다시 풀기
      delete quizState[name];
      renderQuiz(name);
      return;
    }
    show(state.index + 1, 1);
  });

  // 문제를 풀면 "다음" 버튼이 켜지고 그 버튼으로 초점을 옮깁니다 (Enter로 바로 넘어가기)
  state.onAnswer = i => {
    if (i !== state.index) return;
    refreshNav();
    nextBtn.focus({ preventScroll: true });
  };

  // 키보드 ← → 로 이동
  list.onkeydown = e => {
    if (e.key === "ArrowRight" && state.index < total && !nextBtn.disabled) { e.preventDefault(); nextBtn.click(); }
    if (e.key === "ArrowLeft" && !prevBtn.disabled) { e.preventDefault(); prevBtn.click(); }
  };

  list.replaceChildren(stage, nav);
  show(Math.min(state.index, total));
}

// 사이드바 방식: data-quiz가 붙은 #quiz-list는 페이지가 열리면 바로 표시
document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("quiz-list");
  if (list && list.dataset.quiz) renderQuiz(list.dataset.quiz);
});
