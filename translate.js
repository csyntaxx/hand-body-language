// ════════════════════════════════════════════════════════
//  translate.js — 손짓 → 편지 (순서 반영)
//
//  hand-tracking.html 에서:
//    composer = createComposer(document.querySelector('.container'));
//    composer.update(rawGesture);   // 매 프레임 호출
//
//  흐름
//   1) 손짓을 0.8초 유지하면 편지에 한 줄씩 쓰임
//   2) 같은 손짓도 놓인 위치(처음/중간/마지막)에 따라 문장이 달라짐
//   3) 👌(동그라미)를 0.8초 하면 편지 완성
//
//  키보드(테스트용): R = 초기화, Enter = 완성, D = 디버그
// ════════════════════════════════════════════════════════

// ══ 1. 문장표 (손짓 × 위치 × 언어) ══
//  solo    : 손짓이 1개일 때
//  opening : 처음  / middle : 중간  / closing : 마지막
export const SIGNS = {
  WAVE: {
    solo:    { ko: "안녕!",                ja: "やっほー！" },
    opening: { ko: "안녕!",                ja: "やっほー！" },
    middle:  { ko: "참, 잘 지내지?",        ja: "そういえば、元気にしてる？" },
    closing: { ko: "그럼 또 보자!",         ja: "それじゃ、またね！" },
  },
  Thumb_Up: {
    solo:    { ko: "최고야.",              ja: "いいね！" },
    opening: { ko: "있잖아, 너 최고야.",     ja: "ねえ、君って最高だよ。" },
    middle:  { ko: "정말 잘하고 있어.",      ja: "本当によくやってるよ。" },
    closing: { ko: "넌 정말 멋져.",         ja: "君は本当にすごいよ。" },
  },
  Victory: {
    solo:    { ko: "해냈어!",              ja: "やったー！" },
    opening: { ko: "들어봐, 나 해냈어!",     ja: "聞いて、やったよ！" },
    middle:  { ko: "덕분에 기분이 좋아.",    ja: "おかげで気分がいいよ。" },
    closing: { ko: "오늘도 즐겁게 보내자!",  ja: "今日も楽しく過ごそうね！" },
  },
  Closed_Fist: {
    solo:    { ko: "힘내!",               ja: "がんばれ！" },
    opening: { ko: "오늘도 힘내!",         ja: "今日もがんばれ！" },
    middle:  { ko: "포기하지 마.",          ja: "あきらめないでね。" },
    closing: { ko: "언제나 응원할게.",      ja: "いつも応援してるよ。" },
  },
  HEART: {
    solo:    { ko: "좋아해.",              ja: "好きだよ。" },
    opening: { ko: "먼저 말할게, 좋아해.",   ja: "先に言うね、好きだよ。" },
    middle:  { ko: "사실은 많이 좋아해.",    ja: "本当は、すごく好きなんだ。" },
    closing: { ko: "많이 좋아해.",          ja: "大好きだよ。" },
  },
};

// MediaPipe 제스처명 / 커스텀 제스처명 → SIGNS 키
const GESTURE_MAP = {
  Open_Palm:   "WAVE",
  Thumb_Up:    "Thumb_Up",
  Victory:     "Victory",
  Closed_Fist: "Closed_Fist",
  "손하트":     "HEART",
  "동그라미":   "FINISH",   // 👌 편지 완성
};

const FINISH_KEY = "FINISH";
const EMOJI = {
  WAVE: "👋", Thumb_Up: "👍", Victory: "✌️", Closed_Fist: "✊", HEART: "🫶", FINISH: "👌",
};

// ══ 2. 설정값 ══
const HOLD_CONFIRM_MS = 800;    // 손짓 확정까지 유지 시간
const GRACE_MS        = 250;    // 인식이 이 시간보다 짧게 끊기면 무시
const LONG_MIN_MS     = 3500;   // 이 이상 유지하면 말줄임표 + 큰 글씨
const MAX_QUEUE       = 3;      // 편지에 쓸 수 있는 손짓 수
const IDLE_RESET_MS   = 30000;  // 쓰다가 멈추면 이 시간 뒤 초기화
const DONE_RESET_MS   = 20000;  // 완성된 편지를 보여주는 시간

// ══ 3. 위치 / 말투 ══
function assignSlot(index, total) {
  if (total === 1) return "solo";
  if (total === 2) return index === 0 ? "opening" : "closing";
  return ["opening", "middle", "closing"][Math.min(index, 2)];
}

// 오래 유지하면 문장 끝을 말줄임표로 (물음표 문장은 그대로)
function tone(text, holdMs) {
  if (holdMs == null || holdMs < LONG_MIN_MS) return text;
  if (/[?？]$/.test(text)) return text;
  return text.replace(/[.!。！…]+$/, "") + "…";
}
function fontScale(holdMs) {
  return holdMs != null && holdMs >= LONG_MIN_MS ? 1.25 : 1;
}

// inputs: [{ gesture, holdMs }]  →  [{ ko, ja, slot, gesture, fontScale }]
export function compose(inputs) {
  const total = inputs.length;
  return inputs
    .map((item, i) => {
      const sign = SIGNS[item.gesture];
      if (!sign) return null;
      const slot = assignSlot(i, total);
      return {
        ko: tone(sign[slot].ko, item.holdMs),
        ja: tone(sign[slot].ja, item.holdMs),
        slot,
        gesture: item.gesture,
        fontScale: fontScale(item.holdMs),
      };
    })
    .filter(Boolean);
}

// ══ 4. 글자 쓰기 효과 (바뀐 부분만 지우고 다시 씀) ══
function makeSleep(speed) {
  return (ms) => new Promise((r) => setTimeout(r, ms * speed));
}

async function typeTo(el, text, signal, sleep) {
  let cur = el.textContent;
  let p = 0;
  while (p < cur.length && p < text.length && cur[p] === text[p]) p++;
  while (cur.length > p) {
    if (signal.aborted) return;
    cur = cur.slice(0, -1);
    el.textContent = cur;
    await sleep(18);
  }
  for (let i = p + 1; i <= text.length; i++) {
    if (signal.aborted) return;
    el.textContent = text.slice(0, i);
    await sleep(42);
  }
}

// ══ 5. CSS ══
// 폰트 경로는 translate.js 위치 기준 (페이지 위치와 상관없이 찾음)
const FONT_URL = new URL("./fonts/KTEGAKI.ttf", import.meta.url).href;

function injectCSS() {
  if (document.getElementById("tr-css")) return;
  const s = document.createElement("style");
  s.id = "tr-css";
  s.textContent = `
    @import url("https://fonts.googleapis.com/css2?family=Gaegu:wght@400;700&display=swap");
    @font-face {
      font-family: "KTEGAKI";
      src: url("${FONT_URL}") format("truetype");
      font-display: swap;
    }
    #tr-paper {
      position: absolute; top: 48px; left: 50%;
      transform: translateX(-50%);
      width: min(820px, 90vw);
      height: calc(100vh - 48px - 270px);
      min-height: 260px;
      box-sizing: border-box;
      padding: 4.5vh 56px 0;
      background: #fbf6e9; color: #2b2622;
      border-radius: 6px;
      box-shadow: 0 18px 60px rgba(0,0,0,0.55);
      font-family: "KTEGAKI", "Gaegu", "AppleMyungjo", serif;
      overflow: hidden; z-index: 10;
    }
    #tr-empty {
      position: absolute; inset: 0;
      display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 8px;
      color: #a89f8c; font-size: clamp(20px, 3.4vh, 30px);
      pointer-events: none;
    }
    #tr-empty small { font-size: 0.62em; color: #bdb4a2; }
    .tr-line {
      display: flex; gap: 18px; align-items: flex-start;
      margin-bottom: 2.6vh;
      opacity: 0; transform: translateY(8px);
      transition: opacity 0.35s ease, transform 0.35s ease;
    }
    .tr-line.in { opacity: 1; transform: none; }
    .tr-emoji { flex: none; width: 1.6em; font-size: clamp(22px, 3.6vh, 34px); line-height: 1.3; text-align: center; }
    .tr-ko {
      font-family: "Gaegu", "KTEGAKI", "AppleMyungjo", cursive;
      font-size: calc(var(--s, 1) * clamp(24px, 4.4vh, 40px));
      font-weight: 700; line-height: 1.3; min-height: 1.3em;
      transition: font-size 0.3s ease;
    }
    .tr-ja {
      font-family: "KTEGAKI", "Hiragino Maru Gothic ProN", sans-serif;
      font-size: calc(var(--s, 1) * clamp(16px, 2.6vh, 24px));
      color: #6b6358; margin-top: 2px; min-height: 1.3em;
      transition: font-size 0.3s ease;
    }
    #tr-hint {
      position: absolute; left: 0; right: 0; bottom: 12px;
      text-align: center; font-size: 14px; color: #8d8473;
      font-family: sans-serif; pointer-events: none;
    }
    #tr-hint.shake { animation: tr-shake 0.5s ease; color: #c0392b; }
    @keyframes tr-shake {
      0%, 100% { transform: translateX(0); }
      25% { transform: translateX(-6px); } 75% { transform: translateX(6px); }
    }
    #tr-gauge {
      position: absolute; left: 50%; bottom: 40px;
      transform: translateX(-50%);
      width: 44%; display: none; align-items: center; gap: 10px;
      font-family: sans-serif; pointer-events: none;
    }
    #tr-gauge.show { display: flex; }
    #tr-gauge .g-emoji { font-size: 22px; }
    #tr-gauge .g-bar { flex: 1; height: 6px; background: rgba(0,0,0,0.12); border-radius: 3px; overflow: hidden; }
    #tr-gauge .g-fill { height: 100%; width: 0; background: #e0a800; transition: background 0.2s; }
    #tr-gauge.ok .g-fill { background: #2e9e6b; }
    #tr-gauge .g-text { font-size: 12px; color: #8d8473; min-width: 34px; text-align: right; }
    #tr-stamp {
      position: absolute; right: 44px; bottom: 56px;
      width: 74px; height: 74px; border-radius: 50%;
      border: 3px solid #c0392b; color: #c0392b;
      display: flex; align-items: center; justify-content: center;
      font-size: 40px; font-weight: 700;
      opacity: 0; transform: rotate(-12deg) scale(1.7);
      transition: opacity 0.4s ease, transform 0.4s cubic-bezier(.2,1.4,.4,1);
      pointer-events: none;
    }
    #tr-paper.done #tr-stamp { opacity: 0.85; transform: rotate(-12deg) scale(1); }
    #tr-debug {
      position: absolute; bottom: 12px; right: 12px;
      background: rgba(0,0,0,0.82);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 8px; padding: 8px 12px;
      font-size: 12px; font-family: monospace;
      color: #ccc; line-height: 1.65;
      display: none; min-width: 240px; text-align: left; z-index: 40;
    }
    #tr-debug.visible { display: block; }
    #tr-debug .slot { color: #69f0ae; }
    #tr-debug .gest { color: #80d8ff; }
    #tr-debug .dim  { color: #777; }
  `;
  document.head.appendChild(s);
  // 폰트를 미리 불러오고, 실패하면 콘솔에 알림
  document.fonts.load('32px "KTEGAKI"', "やっほー").then(
    (f) => console.log("[font] KTEGAKI", f.length ? "로드 OK" : "로드 실패 — 경로 확인: " + FONT_URL),
    (e) => console.warn("[font] KTEGAKI 실패", e)
  );
  document.fonts.load('32px "Gaegu"', "안녕").catch(() => {});
}

function mk(tag, id, cls) {
  const e = document.createElement(tag);
  if (id)  e.id = id;
  if (cls) e.className = cls;
  return e;
}

// ══ 6. createComposer ══
//  opts.now   : 시간 함수 (테스트용)
//  opts.speed : 글자 쓰는 속도 배율 (테스트용, 기본 1)
export function createComposer(containerEl, opts = {}) {
  const now   = opts.now ?? (() => performance.now());
  const sleep = makeSleep(opts.speed ?? 1);
  injectCSS();

  // ── DOM ──
  const paper   = mk("div", "tr-paper");
  const emptyEl = mk("div", "tr-empty");
  emptyEl.innerHTML = "<div>손짓으로 편지를 써보세요</div><small>手のしぐさで、手紙を書こう</small>";
  const linesEl = mk("div", "tr-lines");
  const stamp   = mk("div", "tr-stamp");
  stamp.textContent = "完";
  const hint    = mk("div", "tr-hint");

  const gauge  = mk("div", "tr-gauge");
  const gEmoji = mk("span", "", "g-emoji");
  const gBar   = mk("div", "", "g-bar");
  const gFill  = mk("div", "", "g-fill");
  const gText  = mk("span", "", "g-text");
  gBar.appendChild(gFill);
  gauge.append(gEmoji, gBar, gText);

  paper.append(emptyEl, linesEl, gauge, stamp, hint);
  containerEl.appendChild(paper);

  const dbgEl = mk("div", "tr-debug");
  containerEl.appendChild(dbgEl);

  // ── 상태 ──
  let queue     = [];        // [{ gesture, holdMs }]
  let state     = "composing"; // composing | done
  let heldKey   = null;
  let heldStart = null;
  let heldMs    = 0;
  let confirmed = false;
  let heldItem  = null;      // 현재 유지 중인 손짓이 큐에 들어간 항목
  let lastSeen  = -Infinity;
  let idleTimer = null;
  let debugMode = false;
  const lines   = [];        // [{ wrap, emoji, koEl, jaEl, target, abort }]

  // ── 줄 만들기 / 동기화 ──
  function makeLine() {
    const wrap  = mk("div", "", "tr-line");
    const emoji = mk("div", "", "tr-emoji");
    const box   = mk("div", "", "tr-box");
    const koEl  = mk("div", "", "tr-ko");
    const jaEl  = mk("div", "", "tr-ja");
    box.append(koEl, jaEl);
    wrap.append(emoji, box);
    return { wrap, emoji, koEl, jaEl, target: { ko: "", ja: "" }, abort: null };
  }

  function animateLine(l) {
    if (l.abort) l.abort.abort();
    const ac = new AbortController();
    l.abort = ac;
    typeTo(l.koEl, l.target.ko, ac.signal, sleep);
    typeTo(l.jaEl, l.target.ja, ac.signal, sleep);
  }

  function syncLines() {
    const parts = compose(queue);
    while (lines.length > parts.length) {
      const l = lines.pop();
      if (l.abort) l.abort.abort();
      l.wrap.remove();
    }
    parts.forEach((p, i) => {
      let l = lines[i];
      if (!l) {
        l = makeLine();
        lines.push(l);
        linesEl.appendChild(l.wrap);
        requestAnimationFrame(() => l.wrap.classList.add("in"));
      }
      l.emoji.textContent = EMOJI[p.gesture] ?? "";
      l.wrap.style.setProperty("--s", String(p.fontScale));
      if (l.target.ko !== p.ko || l.target.ja !== p.ja) {
        l.target = { ko: p.ko, ja: p.ja };
        animateLine(l);
      }
    });
    updateHint();
    updateDebug();
  }

  function updateHint() {
    if (state === "done") {
      hint.textContent = "✉ 편지 완성 · 새 손짓을 하면 새 편지가 시작돼요";
    } else if (queue.length === 0) {
      hint.textContent = "";
    } else if (queue.length >= MAX_QUEUE) {
      hint.textContent = `👌 동그라미로 편지 완성 (${queue.length}/${MAX_QUEUE} · 가득 찼어요)`;
    } else {
      hint.textContent = `👌 동그라미로 편지 완성 · 丸で完成  (${queue.length}/${MAX_QUEUE})`;
    }
    emptyEl.style.display = queue.length === 0 ? "flex" : "none";
    paper.classList.toggle("done", state === "done");
  }

  function flashHint() {
    hint.classList.remove("shake");
    void hint.offsetWidth;
    hint.classList.add("shake");
    setTimeout(() => hint.classList.remove("shake"), 600);
  }

  // ── 자동 초기화 타이머 ──
  function touch() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(reset, state === "done" ? DONE_RESET_MS : IDLE_RESET_MS);
  }

  function reset() {
    clearTimeout(idleTimer);
    queue = [];
    state = "composing";
    heldItem = null;
    syncLines();
  }

  function complete() {
    if (queue.length === 0 || state === "done") return;
    state = "done";
    updateHint();
    touch();
    updateDebug();
  }

  // ── 손짓이 0.8초 유지되어 확정되었을 때 ──
  function onConfirm(key) {
    if (state === "done") {
      if (key === FINISH_KEY) return null;
      reset();                       // 완성된 편지 뒤의 새 손짓 → 새 편지 시작
    }
    if (key === FINISH_KEY) {
      complete();
      return null;
    }
    const last = queue[queue.length - 1];
    if (last && last.gesture === key) return null;   // 같은 손짓 연속 → 무시
    if (queue.length >= MAX_QUEUE) { flashHint(); return null; }
    const item = { gesture: key, holdMs: heldMs };
    queue.push(item);
    syncLines();
    touch();
    return item;
  }

  // ── 유지 게이지 ──
  function updateGauge() {
    if (!heldKey) { gauge.classList.remove("show"); return; }
    gauge.classList.add("show");
    gEmoji.textContent = EMOJI[heldKey] ?? "";
    const p = Math.min(heldMs / HOLD_CONFIRM_MS, 1);
    gFill.style.width = `${p * 100}%`;
    gauge.classList.toggle("ok", confirmed);
    gText.textContent = confirmed ? "✓" : `${Math.round(p * 100)}%`;
  }

  // ── 디버그 ──
  function updateDebug() {
    if (!debugMode) return;
    const total = queue.length;
    let h = `<div style="color:#ffd740;margin-bottom:3px">📝 편지 (${total}/${MAX_QUEUE}) · ${state}</div>`;
    if (total === 0) {
      h += `<div class="dim">비어 있음</div>`;
    } else {
      queue.forEach((item, i) => {
        const ms = item.holdMs != null ? Math.round(item.holdMs) + "ms" : "-";
        h += `<div>[${i + 1}] <span class="gest">${item.gesture}</span> → <span class="slot">${assignSlot(i, total)}</span> ${ms}</div>`;
      });
    }
    if (heldKey) {
      h += `<div style="margin-top:4px">유지: <span class="gest">${heldKey}</span> ${confirmed ? "✓확정" : Math.round(heldMs) + "ms"}</div>`;
    }
    dbgEl.innerHTML = h;
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "d" || e.key === "D") {
      debugMode = !debugMode;
      dbgEl.classList.toggle("visible", debugMode);
      updateDebug();
    } else if (e.key === "r" || e.key === "R") {
      reset();
    } else if (e.key === "Enter") {
      complete();
    }
  });

  syncLines();

  // ══ 공개 API ══
  return {
    // rawGesture: MediaPipe 카테고리명 / 커스텀명 / null
    update(rawGesture) {
      const t = now();
      let mapped = rawGesture ? (GESTURE_MAP[rawGesture] ?? null) : null;

      // 인식이 잠깐(GRACE_MS 이내) 끊긴 건 유지 중으로 본다
      if (mapped !== null) lastSeen = t;
      else if (heldKey !== null && t - lastSeen < GRACE_MS) mapped = heldKey;

      if (mapped !== heldKey) {
        heldKey   = mapped;
        heldStart = mapped ? t : null;
        confirmed = false;
        heldMs    = 0;
        heldItem  = null;
      } else if (heldKey) {
        heldMs = t - heldStart;
        if (!confirmed && heldMs >= HOLD_CONFIRM_MS) {
          confirmed = true;
          heldItem = onConfirm(heldKey);
        } else if (confirmed && heldItem) {
          const wasLong = heldItem.holdMs >= LONG_MIN_MS;
          heldItem.holdMs = heldMs;
          if (wasLong !== heldMs >= LONG_MIN_MS) syncLines();
        }
      }
      updateGauge();
      updateDebug();
    },
    reset,
    complete,
    getState() {
      return {
        state,
        queue: queue.map((q) => ({ ...q })),
        parts: compose(queue),
        lines: lines.map((l) => ({ ko: l.koEl.textContent, ja: l.jaEl.textContent })),
      };
    },
  };
}
