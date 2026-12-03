// =========================================
// COSMOS · 팝업(모달) 열기/닫기
// 열기: data-modal="팝업 id" 를 단 요소를 클릭하거나 Enter/Space
// 닫기: × 버튼, 바깥 어두운 영역 클릭, Esc 키
// =========================================

let openedModal = null;
let lastFocused = null;

function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  lastFocused = document.activeElement;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  openedModal = modal;
  modal.querySelector(".modal-close")?.focus();
}

function closeModal() {
  if (!openedModal) return;
  openedModal.hidden = true;
  document.body.classList.remove("modal-open");
  openedModal = null;
  lastFocused?.focus();
}

// 열기: data-quiz가 있으면 그 문제 묶음을 먼저 채운 뒤 엽니다 (quiz.js의 renderQuiz)
function openFromTrigger(trigger) {
  if (trigger.dataset.quiz && typeof renderQuiz === "function") {
    renderQuiz(trigger.dataset.quiz, trigger.dataset.quizTitle);
  }
  openModal(trigger.dataset.modal);
}

document.querySelectorAll("[data-modal]").forEach(trigger => {
  trigger.addEventListener("click", () => openFromTrigger(trigger));
  trigger.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openFromTrigger(trigger);
    }
  });
});

// 닫기: × 버튼, 배경
document.querySelectorAll(".modal [data-close]").forEach(el => {
  el.addEventListener("click", closeModal);
});

// 닫기: Esc
document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeModal();
});
