// =========================================
// COSMOS · 효과음(SFX)
//
// 소리 파일 없이 브라우저가 직접 소리를 만들어 냅니다 (Web Audio API).
// 그래서 HTML을 더블클릭해서 열어도 소리가 납니다.
//
// 사용법: 소리를 낼 요소에 data-sfx="소리 이름"을 붙입니다.
//   <div class="planet clickable" data-sfx="warp"> … </div>
//
// 소리 목록
//   warp  : 우주 워프 — 바람이 휙 지나가는 소리 + 반짝이는 차임 (팝업 열기)
// =========================================

let audioCtx = null;

// 브라우저는 사용자가 클릭한 뒤에만 소리를 낼 수 있게 합니다. 첫 클릭 때 만듭니다.
function getAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

// 공통: 전체 음량과 우주 같은 메아리(딜레이)를 거쳐 스피커로
function createOutput(ctx, volume) {
  const master = ctx.createGain();
  master.gain.value = volume;

  const delay = ctx.createDelay();
  delay.delayTime.value = 0.18;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.35;
  const wet = ctx.createGain();
  wet.gain.value = 0.4;

  master.connect(ctx.destination);
  master.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  wet.connect(ctx.destination);
  return master;
}

// 바람이 휙 지나가는 소리: 잡음을 걸러서 높이를 끌어올림
function whoosh(ctx, out, t, duration) {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 4;
  filter.frequency.setValueAtTime(300, t);
  filter.frequency.exponentialRampToValueAtTime(3200, t + duration * 0.8);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.9, t + duration * 0.35);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

  noise.connect(filter).connect(gain).connect(out);
  noise.start(t);
  noise.stop(t + duration);
}

// 반짝이는 차임: 맑은 음 하나
function chime(ctx, out, t, freq, duration, level) {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, t);

  // 살짝 떨리는 느낌
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 6;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = freq * 0.004;
  lfo.connect(lfoGain).connect(osc.frequency);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

  osc.connect(gain).connect(out);
  osc.start(t); lfo.start(t);
  osc.stop(t + duration); lfo.stop(t + duration);
}

const SOUNDS = {
  warp(ctx) {
    const out = createOutput(ctx, 0.28);
    const t = ctx.currentTime + 0.01;
    whoosh(ctx, out, t, 0.55);
    // 올라가는 3음 (미·시·미) — 문이 열리는 느낌
    chime(ctx, out, t + 0.22, 659.25, 0.9, 0.35);
    chime(ctx, out, t + 0.32, 987.77, 0.9, 0.3);
    chime(ctx, out, t + 0.42, 1318.51, 1.2, 0.28);
  }
};

function playSfx(name) {
  const ctx = getAudio();
  if (!ctx || !SOUNDS[name]) return;
  try { SOUNDS[name](ctx); } catch (e) { /* 소리가 안 나도 화면 동작은 그대로 */ }
}

// data-sfx가 붙은 요소: 클릭 또는 Enter/Space 때 소리
document.querySelectorAll("[data-sfx]").forEach(el => {
  el.addEventListener("click", () => playSfx(el.dataset.sfx));
  el.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") playSfx(el.dataset.sfx);
  });
});
