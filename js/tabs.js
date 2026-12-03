// =========================================
// COSMOS · 탭 네비게이션 (지구형 / 목성형 행성 전환)
// .planet-tabs 버튼의 data-target 값과 같은 id의 .tab-panel만 보여 줍니다.
// 주소 끝에 #jovian 처럼 붙여 열면 그 탭이 먼저 열립니다.
// =========================================

const tabButtons = document.querySelectorAll(".planet-tabs button");
const tabPanels = document.querySelectorAll(".tab-panel");

function showTab(id) {
  tabButtons.forEach(btn => {
    btn.setAttribute("aria-selected", btn.dataset.target === id ? "true" : "false");
  });
  tabPanels.forEach(panel => {
    panel.hidden = panel.id !== id;
  });
}

tabButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    showTab(btn.dataset.target);
    history.replaceState(null, "", "#" + btn.dataset.target);
  });
});

// 처음 열 때: 주소의 #값이 탭이면 그 탭, 아니면 첫 번째 탭
const startId = location.hash.slice(1);
const hasTab = [...tabButtons].some(btn => btn.dataset.target === startId);
showTab(hasTab ? startId : tabButtons[0].dataset.target);
