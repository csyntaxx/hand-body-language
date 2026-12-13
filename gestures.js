// ═══════════════════════════════════════════════════════
//  gestures.js — 손짓 데이터 + 편지 경험
//
//  사용법 (hand-tracking.html):
//    import { createLetterUI } from './gestures.js';
//    const ui = createLetterUI(document.querySelector('.container'));
//    ui.onGesture(rawGestureName);  // 매 프레임 호출, null 가능
//
//  흐름:
//    서로 다른 손짓 3개를 각각 0.8초 유지
//    → n번째 손짓이 n번째 줄 문장 결정
//    → 3줄 완성되면 언어 탭 표시
//
//  테스트:
//    키보드 1~5 : 즉시 손짓 입력
//    R          : 초기화
//    Enter      : 강제 완성
// ═══════════════════════════════════════════════════════

// ══ 1. 손짓 데이터 ══
// lines 배열 순서 = 몇 번째로 한 손짓인지 (0 = 첫 번째, 1 = 두 번째, 2 = 세 번째)
export const GESTURES = {
  wave: {
    emoji: "👋",
    keys:  ["Open_Palm"],
    name:  "손 흔들기",
    lines: [
      { ko: "안녕, 다음에 올 너에게.",    ja: "こんにちは、次に来るあなたへ。",        zh: "你好，下一位来到这里的你。",          en: "Hello, to you who comes next." },
      { ko: "반가워.",                   ja: "会えてうれしい。",                   zh: "虽然没见过你，但很高兴认识你。",        en: "We've never met, but I'm glad you're here." },
      { ko: "그럼 잘 지내, 안녕!",        ja: "それじゃ、元気でね！",               zh: "那么，保重啦！",                      en: "Take care, goodbye!" },
    ],
  },
  thumbsUp: {
    emoji: "👍",
    keys:  ["Thumb_Up"],
    name:  "엄지척",
    lines: [
      { ko: "여기까지 와 준 너, 멋져.",    ja: "ここまで来たあなた、すてきだよ。",      zh: "来到这里的你，真棒。",                 en: "It's great that you made it here." },
      { ko: "지금 모습 그대로 좋아.",      ja: "今のままのあなたでいい。",             zh: "现在的你就很好。",                    en: "You're good just as you are." },
      { ko: "오늘의 주인공은 너야.",       ja: "今日の主役はあなただよ。",             zh: "今天的主角是你。",                    en: "Today is all about you." },
    ],
  },
  victory: {
    emoji: "✌️",
    keys:  ["Victory"],
    name:  "브이",
    lines: [
      { ko: "나는 지금 기분이 좋아!",        ja: "私は今、いい気分！",                  zh: "我现在心情很好！",                    en: "I'm feeling good right now!" },
      { ko: "이 기분, 너에게도 나눠 줄게.",   ja: "この気分、あなたにも分けるね。",        zh: "这份好心情，分给你一点。",              en: "I'm sharing this feeling with you." },
      { ko: "마지막은 같이 브이!",           ja: "最後は一緒にピース！",                 zh: "最后一起比个耶吧！",                  en: "One last peace sign, together!" },
    ],
  },
  fist: {
    emoji: "✊",
    keys:  ["Closed_Fist"],
    name:  "주먹",
    lines: [
      { ko: "힘내, 너 혼자가 아니야.",      ja: "がんばって、ひとりじゃないよ。",        zh: "加油，你不是一个人。",                 en: "Hang in there, you're not alone." },
      { ko: "천천히 가도 괜찮아.",          ja: "ゆっくりでも大丈夫。",                 zh: "慢慢来也没关系。",                    en: "It's okay to take it slow." },
      { ko: "여기서 계속 응원할게.",         ja: "ここからずっと応援してるね。",          zh: "我会在这里一直为你加油。",              en: "I'll keep cheering for you from here." },
    ],
  },
  heart: {
    emoji: "🫶",
    keys:  ["손하트"],
    name:  "두 손 하트",
    lines: [
      { ko: "너에게 마음 하나 두고 가.",     ja: "あなたに、心をひとつ置いていくね。",    zh: "我把一份心意留给你。",                 en: "I'm leaving a bit of my heart for you." },
      { ko: "이름은 몰라도 네가 소중해.",    ja: "名前は知らないけど、あなたは大切な人。", zh: "不知道你的名字，但你很珍贵。",          en: "I don't know your name, but you matter." },
      { ko: "다음 사람에게도 이 마음을 전해 줘.", ja: "次の人にも、この気持ちを届けてね。", zh: "请把这份心意传给下一个人。",            en: "Please pass this on to the next person." },
    ],
  },
};

// ══ 2. 인식명 → 손짓 키 (GESTURES에서 자동 생성) ══
const RAW_TO_KEY = {};
for (const [key, g] of Object.entries(GESTURES))
  for (const raw of g.keys) RAW_TO_KEY[raw] = key;

const KEY_NUM = { "1": "wave", "2": "thumbsUp", "3": "victory", "4": "fist", "5": "heart" };

// ══ 3. 설정값 ══
const HOLD_MS      = 800;
const GRACE_MS     = 250;
const IDLE_WAIT_MS = 30_000;
const DONE_WAIT_MS = 20_000;
const MAX_LINES    = 3;

// ══ 4. 헬퍼 ══
const sleep = ms => new Promise(r => setTimeout(r, ms));

function mk(tag, id, cls) {
  const el = document.createElement(tag);
  if (id)  el.id        = id;
  if (cls) el.className = cls;
  return el;
}

// ══ 5. CSS 주입 ══
const FONT_URL = new URL("./fonts/KTEGAKI.ttf", import.meta.url).href;

function injectCSS() {
  if (document.getElementById("gs-css")) return;
  const s = document.createElement("style");
  s.id = "gs-css";
  s.textContent = `
    @import url("https://fonts.googleapis.com/css2?family=Gaegu:wght@400;700&display=swap");
    @font-face { font-family:"KTEGAKI"; src:url("${FONT_URL}") format("truetype"); font-display:swap; }

    /* ── 편지 종이 ── */
    #gs-paper {
      position: fixed; top: 48px; left: 50%;
      transform: translateX(-50%);
      width: min(820px, 90vw);
      height: calc(100vh - 48px - 255px);
      min-height: 240px;
      box-sizing: border-box;
      padding: 22px 48px 18px;
      background: #fbf6e9; color: #2b2622;
      border-radius: 6px;
      box-shadow: 0 18px 60px rgba(0,0,0,0.65);
      font-family: "KTEGAKI","Gaegu","AppleMyungjo",serif;
      overflow: hidden; z-index: 10;
      display: flex; flex-direction: column;
    }

    /* ── 헤더 (진행 점 + 언어 탭) ── */
    #gs-header { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; flex-shrink: 0; }
    #gs-dots   { display: flex; gap: 9px; }
    .gs-dot {
      width: 12px; height: 12px; border-radius: 50%;
      background: #d9d2c5; transition: background 0.35s;
    }
    .gs-dot.filled { background: #2b2622; }

    /* ── 언어 탭 ── */
    #gs-tabs { display: none; gap: 6px; margin-left: auto; }
    #gs-tabs.show { display: flex; }
    .gs-tab {
      padding: 3px 11px; border-radius: 20px;
      border: 1.5px solid #c8c0b2; background: none; cursor: pointer;
      font-family: inherit; font-size: 13px; color: #8d8473; transition: all 0.18s;
    }
    .gs-tab.active { background: #2b2622; color: #fbf6e9; border-color: #2b2622; }
    .gs-tab:hover:not(.active) { background: rgba(0,0,0,0.07); }

    /* ── 편지 줄 ── */
    #gs-lines { flex: 1; display: flex; flex-direction: column; justify-content: flex-start; }
    .gs-line {
      display: flex; gap: 16px; align-items: flex-start; margin-bottom: 18px;
      opacity: 0; transform: translateY(8px);
      transition: opacity 0.3s ease, transform 0.3s ease;
    }
    .gs-line.in { opacity: 1; transform: none; }
    .gs-emoji { flex: none; width: 1.4em; font-size: clamp(22px, 3.6vh, 34px); line-height: 1.3; text-align: center; }
    .gs-text {
      font-family: "Gaegu","KTEGAKI",cursive; font-weight: 700;
      font-size: clamp(22px, 4vh, 36px); line-height: 1.35; min-height: 1.35em; flex: 1;
    }

    /* ── 힌트 ── */
    #gs-hint {
      flex-shrink: 0; margin-top: auto; padding-top: 10px;
      font-size: 13px; color: #aaa; font-family: sans-serif; text-align: center;
    }

    /* ── 홀드 게이지 ── */
    #gs-gauge {
      position: fixed; left: 50%; bottom: 228px;
      transform: translateX(-50%);
      display: none; align-items: center; gap: 10px;
      width: min(360px, 60vw); pointer-events: none; z-index: 11;
    }
    #gs-gauge.show { display: flex; }
    #gs-gauge .gg-emoji { font-size: 22px; }
    #gs-gauge .gg-track {
      flex: 1; height: 5px; background: rgba(255,255,255,0.15); border-radius: 3px; overflow: hidden;
    }
    #gs-gauge .gg-fill {
      height: 100%; width: 0%; border-radius: 3px; background: #e0a800; transition: background 0.2s;
    }
    #gs-gauge.ready .gg-fill { background: #2e9e6b; }
    #gs-gauge .gg-label { font-size: 11px; color: rgba(255,255,255,0.4); min-width: 30px; text-align: right; font-family: monospace; }

    /* ── 키보드 가이드 ── */
    #gs-keyguide {
      position: fixed; left: 50%; bottom: 192px;
      transform: translateX(-50%);
      display: flex; gap: 10px; pointer-events: none; z-index: 11;
    }
    .gg-key   { display: flex; flex-direction: column; align-items: center; gap: 2px; }
    .gg-key .kk-num   { font-size: 10px; color: rgba(255,255,255,0.28); font-family: monospace; }
    .gg-key .kk-emoji { font-size: 22px; opacity: 0.45; transition: opacity 0.12s, transform 0.12s; }
    .gg-key.pressed .kk-emoji { opacity: 1; transform: scale(1.35); }
    .gg-key.used    .kk-emoji { opacity: 0.15; }
  `;
  document.head.appendChild(s);
}

// ══ 6. createLetterUI ══
export function createLetterUI(containerEl) {
  injectCSS();

  // ── DOM 생성 ──
  const paper    = mk("div", "gs-paper");
  const header   = mk("div", "gs-header");
  const dotsWrap = mk("div", "gs-dots");
  const tabs     = mk("div", "gs-tabs");
  const linesDiv = mk("div", "gs-lines");
  const hint     = mk("div", "gs-hint");
  const gauge    = mk("div", "gs-gauge");
  const keyguide = mk("div", "gs-keyguide");

  // 진행 점 3개
  const dots = Array.from({ length: MAX_LINES }, () => {
    const d = mk("div", "", "gs-dot");
    dotsWrap.appendChild(d);
    return d;
  });

  // 언어 탭
  const LANGS = [
    { code: "ja", label: "日本語" },
    { code: "ko", label: "한국어" },
    { code: "zh", label: "中文" },
    { code: "en", label: "English" },
  ];
  const tabBtns = LANGS.map(({ code, label }) => {
    const btn = mk("button", "", "gs-tab" + (code === "ko" ? " active" : ""));
    btn.textContent = label;
    btn.dataset.lang = code;
    tabs.appendChild(btn);
    return btn;
  });

  // 편지 줄 3개
  const lineEls = Array.from({ length: MAX_LINES }, () => {
    const row  = mk("div", "", "gs-line");
    const emo  = mk("div", "", "gs-emoji");
    const text = mk("div", "", "gs-text");
    row.append(emo, text);
    linesDiv.appendChild(row);
    return { row, emo, text };
  });

  // 게이지
  const ggEmoji = mk("div", "", "gg-emoji");
  const ggTrack = mk("div", "", "gg-track");
  const ggFill  = mk("div", "", "gg-fill");
  const ggLabel = mk("div", "", "gg-label");
  ggTrack.appendChild(ggFill);
  gauge.append(ggEmoji, ggTrack, ggLabel);

  // 키보드 가이드
  const keyEls = {};
  Object.entries(GESTURES).forEach(([key, g], i) => {
    const wrap = mk("div", "", "gg-key");
    const num  = mk("div", "", "kk-num");
    const emo  = mk("div", "", "kk-emoji");
    num.textContent = i + 1;
    emo.textContent = g.emoji;
    wrap.dataset.key = key;
    wrap.append(num, emo);
    keyguide.appendChild(wrap);
    keyEls[key] = wrap;
  });

  header.append(dotsWrap, tabs);
  paper.append(header, linesDiv, hint);
  document.body.append(paper, gauge, keyguide);

  // ── 상태 ──
  let queue    = [];
  let usedKeys = new Set();
  let heldKey  = null;
  let heldStart = null;
  let heldMs   = 0;
  let gapStart = null;
  let done     = false;
  let curLang  = "ko";
  let idleTimer = null;
  let abortCtrl = null;

  hint.textContent = "서로 다른 손짓 3가지로 편지를 써 보세요";

  // ── 타입라이터 ──
  async function typeIn(el, text, signal) {
    el.textContent = "";
    for (let i = 1; i <= text.length; i++) {
      if (signal.aborted) return;
      el.textContent = text.slice(0, i);
      await sleep(42);
    }
  }

  async function typeSwitch(signal) {
    const rows   = lineEls.slice(0, queue.length);
    let maxLen   = Math.max(...rows.map(r => r.text.textContent.length), 0);
    // 모두 동시에 지우기
    for (let i = maxLen; i >= 0; i--) {
      if (signal.aborted) return;
      rows.forEach(r => { r.text.textContent = r.text.textContent.slice(0, i); });
      await sleep(14);
    }
    // 새 언어로 동시에 쓰기
    const texts  = queue.map((item, idx) => GESTURES[item.key].lines[idx][curLang]);
    const maxNew = Math.max(...texts.map(t => t.length), 0);
    for (let i = 1; i <= maxNew; i++) {
      if (signal.aborted) return;
      rows.forEach((r, j) => { r.text.textContent = texts[j].slice(0, i); });
      await sleep(34);
    }
  }

  // ── 렌더 ──
  function renderLine(idx) {
    if (abortCtrl) abortCtrl.abort();
    abortCtrl = new AbortController();
    const item = queue[idx];
    const g    = GESTURES[item.key];
    const el   = lineEls[idx];
    el.emo.textContent = g.emoji;
    el.row.classList.add("in");
    typeIn(el.text, g.lines[idx][curLang], abortCtrl.signal);
  }

  function switchLang(lang) {
    curLang = lang;
    tabBtns.forEach(b => b.classList.toggle("active", b.dataset.lang === lang));
    if (abortCtrl) abortCtrl.abort();
    abortCtrl = new AbortController();
    typeSwitch(abortCtrl.signal);
  }

  // ── 게이지 ──
  function showGauge(key, ratio) {
    ggEmoji.textContent = GESTURES[key].emoji;
    ggFill.style.width  = (ratio * 100) + "%";
    ggLabel.textContent = Math.round(ratio * 100) + "%";
    gauge.classList.toggle("ready", ratio >= 1);
    gauge.classList.add("show");
  }
  function hideGauge() {
    gauge.classList.remove("show", "ready");
    ggFill.style.width = "0%";
  }

  // ── 진행 점 ──
  function updateDots() {
    dots.forEach((d, i) => d.classList.toggle("filled", i < queue.length));
  }

  // ── 완성 ──
  function complete() {
    done = true;
    clearIdleTimer();
    updateDots();
    tabs.classList.add("show");
    hint.textContent = "탭을 눌러 다른 언어로 읽어 보세요";
    setTimeout(reset, DONE_WAIT_MS);
  }

  // ── 아이들 타이머 ──
  function resetIdleTimer() {
    clearIdleTimer();
    if (queue.length > 0 && queue.length < MAX_LINES)
      idleTimer = setTimeout(reset, IDLE_WAIT_MS);
  }
  function clearIdleTimer() { clearTimeout(idleTimer); idleTimer = null; }

  // ── 손짓 확정 ──
  function confirm(key) {
    heldKey = null; heldStart = null; heldMs = 0; gapStart = null;
    hideGauge();
    usedKeys.add(key);
    if (keyEls[key]) keyEls[key].classList.add("used");

    const idx = queue.length;
    queue.push({ key });
    updateDots();
    renderLine(idx);
    resetIdleTimer();

    if (queue.length >= MAX_LINES) setTimeout(complete, 500);
  }

  // ── 초기화 ──
  function reset() {
    clearIdleTimer();
    if (abortCtrl) { abortCtrl.abort(); abortCtrl = null; }
    done = false; queue = []; usedKeys = new Set();
    heldKey = null; heldStart = null; heldMs = 0; gapStart = null;
    curLang = "ko";
    lineEls.forEach(el => { el.row.classList.remove("in"); el.emo.textContent = ""; el.text.textContent = ""; });
    dots.forEach(d => d.classList.remove("filled"));
    tabs.classList.remove("show");
    tabBtns.forEach(b => b.classList.toggle("active", b.dataset.lang === "ko"));
    Object.values(keyEls).forEach(el => el.classList.remove("used", "pressed"));
    hint.textContent = "서로 다른 손짓 3가지로 편지를 써 보세요";
    hideGauge();
  }

  // ── 언어 탭 클릭 ──
  tabs.addEventListener("click", e => {
    const btn = e.target.closest(".gs-tab");
    if (!btn || !done) return;
    switchLang(btn.dataset.lang);
  });

  // ── 키보드 ──
  document.addEventListener("keydown", e => {
    const key = KEY_NUM[e.key];
    if (key) {
      if (!done && !usedKeys.has(key) && queue.length < MAX_LINES) {
        if (keyEls[key]) keyEls[key].classList.add("pressed");
        confirm(key);
      }
      return;
    }
    if (e.key === "r" || e.key === "R") { reset(); return; }
    if (e.key === "Enter" && !done && queue.length > 0) { complete(); return; }
  });

  document.addEventListener("keyup", e => {
    const key = KEY_NUM[e.key];
    if (key && keyEls[key])
      setTimeout(() => keyEls[key].classList.remove("pressed"), 150);
  });

  // ── 공개 API ──
  return {
    onGesture(rawGesture) {
      if (done) return;
      const now = performance.now();

      // 이미 쓴 손짓 → null 처리
      let key = RAW_TO_KEY[rawGesture] ?? null;
      if (key && usedKeys.has(key)) key = null;

      if (key !== null && key === heldKey) {
        // 같은 손짓 유지 중
        gapStart = null;
        heldMs   = now - heldStart;
        showGauge(key, Math.min(heldMs / HOLD_MS, 1));
        if (heldMs >= HOLD_MS) confirm(key);

      } else if (key === null && heldKey !== null) {
        // 손짓이 잠깐 끊김 → grace 기간 동안 타이머 유지
        if (!gapStart) {
          gapStart = now;
        } else if (now - gapStart > GRACE_MS) {
          heldKey = null; heldStart = null; heldMs = 0; gapStart = null;
          hideGauge();
          return;
        }
        // grace 기간 중엔 타이머 계속 진행
        if (heldKey) {
          heldMs = now - heldStart;
          showGauge(heldKey, Math.min(heldMs / HOLD_MS, 1));
          if (heldMs >= HOLD_MS) confirm(heldKey);
        }

      } else {
        // 새 손짓 or null
        gapStart  = null;
        heldKey   = key;
        heldStart = key ? now : null;
        heldMs    = 0;
        if (!key) hideGauge();
      }
    },

    reset,
  };
}
