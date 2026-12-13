// ════════════════════════════════════════════════════════
//  translate.js — 손짓 → 편지 작성 모듈
//
//  통합 (hand-tracking.html에 추가할 3줄):
//    import { createComposer } from './translate.js';
//    // loadeddata 콜백 안에서:
//    composer = createComposer(document.querySelector('.container'));
//    // detect() 루프 안에서:
//    composer.update(custom?.name ?? result.gestures[0]?.[0]?.categoryName ?? null);
// ════════════════════════════════════════════════════════

// ══ 1. SIGNS 표 ══
// 슬롯별 기본 텍스트. 구두점은 holdMs 모디파이어가 붙임.
export const SIGNS = {
  WAVE: {
    solo:    { ko: "안녕",            ja: "やっほー" },
    opening: { ko: "안녕",            ja: "やっほー" },
    middle:  { ko: "잘 지내고 있어",  ja: "元気にしてた" },
    closing: { ko: "또 봐",           ja: "またね" },
  },
  Thumb_Up: {
    solo:    { ko: "최고야",          ja: "いいね" },
    opening: { ko: "정말 대단해",     ja: "本当にすごいよ" },
    middle:  { ko: "최고야",          ja: "いいね" },
    closing: { ko: "정말 대단해",     ja: "本当にすごいよ" },
  },
  Victory: {
    solo:    { ko: "해냈어",          ja: "やったー" },
    opening: { ko: "해냈어",          ja: "やったー" },
    middle:  { ko: "너무 기뻐",       ja: "すごく嬉しい" },
    closing: { ko: "함께해서 좋았어", ja: "一緒にいられてよかった" },
  },
  Closed_Fist: {
    solo:    { ko: "힘내",            ja: "がんばれ" },
    opening: { ko: "언제나 응원할게", ja: "いつも応援してるよ" },
    middle:  { ko: "힘내",            ja: "がんばれ" },
    closing: { ko: "믿고 있어",       ja: "信じてるよ" },
  },
  HEART: {
    solo:    { ko: "좋아해",          ja: "好きだよ" },
    opening: { ko: "좋아해",          ja: "好きだよ" },
    middle:  { ko: "정말 많이 좋아해", ja: "大好きだよ" },
    closing: { ko: "정말 많이 좋아해", ja: "大好きだよ" },
  },
};

// MediaPipe 제스처명 / 커스텀명 → SIGNS 키
const GESTURE_MAP = {
  'Open_Palm':   'WAVE',
  'Thumb_Up':    'Thumb_Up',
  'Victory':     'Victory',
  'Closed_Fist': 'Closed_Fist',
  '손하트':      'HEART',
};

// ══ 2. 슬롯 / 모디파이어 ══

function assignSlot(index, total) {
  if (total === 1) return 'solo';
  if (total === 2) return index === 0 ? 'opening' : 'closing';
  return ['opening', 'middle', 'closing'][index];
}

const SHORT_MAX_MS = 2000; // holdMs < 2 s → "!"
const LONG_MIN_MS  = 3500; // holdMs ≥ 3.5 s → "…" + 큰 글씨

function getSuffix(holdMs) {
  if (holdMs == null)        return '!';  // 확정 직후 기본값
  if (holdMs < SHORT_MAX_MS) return '!';
  if (holdMs >= LONG_MIN_MS) return '…';
  return '.';
}

function getFontScale(holdMs) {
  return holdMs != null && holdMs >= LONG_MIN_MS ? 1.3 : 1.0;
}

// ══ 3. compose() ══
export function compose(inputs) {
  const total = inputs.length;
  if (total === 0) return [];
  return inputs.map((item, i) => {
    const sign = SIGNS[item.gesture];
    if (!sign) return null;
    const slot      = assignSlot(i, total);
    const suffix    = getSuffix(item.holdMs);
    const fontScale = getFontScale(item.holdMs);
    return {
      ko: sign[slot].ko + suffix,
      ja: sign[slot].ja + suffix,
      slot, gesture: item.gesture, fontScale,
    };
  }).filter(Boolean);
}

// ══ 4. 애니메이션 헬퍼 ══

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function typeEl(el, newText, signal) {
  // 기존 텍스트 지우기
  while (el.textContent.length > 0) {
    if (signal.aborted) return;
    el.textContent = el.textContent.slice(0, -1);
    await sleep(20);
  }
  // 새 텍스트 쓰기
  for (let i = 1; i <= newText.length; i++) {
    if (signal.aborted) return;
    el.textContent = newText.slice(0, i);
    await sleep(46);
  }
}

// ══ 5. CSS 주입 ══

function injectCSS() {
  if (document.getElementById('tr-css')) return;
  const s = document.createElement('style');
  s.id = 'tr-css';
  s.textContent = `
    #tr-panel {
      position: absolute; bottom: 55px; left: 50%;
      transform: translateX(-50%);
      width: 92%; text-align: center;
      pointer-events: none; z-index: 10;
    }
    #tr-ko {
      font-size: 38px; font-weight: 900; color: #fff;
      text-shadow: 0 2px 16px rgba(0,0,0,0.9);
      transition: font-size 0.35s ease;
      min-height: 1.1em; letter-spacing: -0.5px;
    }
    #tr-ja {
      font-size: 22px; color: rgba(255,255,255,0.72);
      text-shadow: 0 2px 10px rgba(0,0,0,0.75);
      margin-top: 3px;
      transition: font-size 0.35s ease;
      min-height: 1.1em;
    }

    /* 엽서 완성 오버레이 */
    #tr-postcard {
      position: absolute; inset: 0;
      background: rgba(255,252,240,0.93);
      border-radius: 8px;
      display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 14px;
      opacity: 0; pointer-events: none;
      transition: opacity 0.4s ease; z-index: 20;
    }
    #tr-postcard.show { opacity: 1; }
    #tr-postcard .pc-label {
      font-size: 11px; letter-spacing: 2px;
      color: #aaa; text-transform: uppercase;
    }
    #tr-postcard .pc-ko {
      font-size: 34px; font-weight: 900; color: #222;
      text-shadow: none;
    }
    #tr-postcard .pc-ja {
      font-size: 21px; color: #555;
      text-shadow: none;
    }

    /* 편지 디버그 (우측 하단) */
    #tr-debug {
      position: absolute; bottom: 12px; right: 12px;
      background: rgba(0,0,0,0.80);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 8px; padding: 8px 12px;
      font-size: 12px; font-family: monospace;
      color: #ccc; line-height: 1.65;
      display: none; min-width: 220px;
      text-align: left; z-index: 15;
    }
    #tr-debug.visible { display: block; }
    #tr-debug .slot  { color: #69f0ae; }
    #tr-debug .gest  { color: #80d8ff; }
    #tr-debug .held  { color: #ff9800; }
    #tr-debug .dim   { color: #555; }
  `;
  document.head.appendChild(s);
}

// ══ 6. createComposer() ══

function mk(tag, id, cls) {
  const e = document.createElement(tag);
  if (id)  e.id        = id;
  if (cls) e.className = cls;
  return e;
}

export function createComposer(containerEl) {
  injectCSS();

  // ── DOM ──
  const panel = mk('div', 'tr-panel');
  const koEl  = mk('div', 'tr-ko');
  const jaEl  = mk('div', 'tr-ja');
  panel.append(koEl, jaEl);
  containerEl.appendChild(panel);

  const postcard = mk('div', 'tr-postcard');
  const pcLabel  = mk('div', '', 'pc-label');
  const pcKo     = mk('div', '', 'pc-ko');
  const pcJa     = mk('div', '', 'pc-ja');
  pcLabel.textContent = '✉ 편지 완성';
  postcard.append(pcLabel, pcKo, pcJa);
  containerEl.appendChild(postcard);

  const dbgEl = mk('div', 'tr-debug');
  containerEl.appendChild(dbgEl);

  // ── 상수 ──
  const HOLD_CONFIRM_MS = 800;
  const IDLE_TIMEOUT_MS = 2000;
  const MAX_QUEUE       = 3;

  // ── 상태 ──
  let queue      = [];   // { gesture: string, holdMs: number|null }
  let heldKey    = null; // SIGNS 키 (현재 감지 중)
  let heldStart  = null; // performance.now()
  let confirmed  = false;
  let heldMs     = 0;    // 현재 홀드 시간
  let idleTimer  = null;
  let completing = false;
  let debugMode  = false;
  let abortCtrl  = null;

  // ── 타입라이터 ──
  async function animateTo(koText, jaText, fontScale = 1.0) {
    if (abortCtrl) abortCtrl.abort();
    abortCtrl = new AbortController();
    const sig = abortCtrl.signal;

    koEl.style.fontSize = Math.round(38 * fontScale) + 'px';
    jaEl.style.fontSize = Math.round(22 * fontScale) + 'px';

    await Promise.all([
      typeEl(koEl, koText, sig),
      typeEl(jaEl, jaText, sig),
    ]);
  }

  // ── 렌더 ──
  function render() {
    const parts = compose(queue);
    if (parts.length === 0) { animateTo('', ''); return; }
    const ko        = parts.map(p => p.ko).join('  ');
    const ja        = parts.map(p => p.ja).join('  ');
    const fontScale = Math.max(...parts.map(p => p.fontScale));
    animateTo(ko, ja, fontScale);
  }

  // ── 아이들 타이머 ──
  function resetIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (queue.length > 0) complete(); }, IDLE_TIMEOUT_MS);
  }

  // ── 엽서 완성 ──
  function complete() {
    if (completing) return;
    completing = true;
    clearTimeout(idleTimer);

    const parts  = compose(queue);
    pcKo.textContent = parts.map(p => p.ko).join('  ');
    pcJa.textContent = parts.map(p => p.ja).join('  ');
    postcard.classList.add('show');
    updateDebug();

    setTimeout(() => {
      postcard.classList.remove('show');
      setTimeout(() => {
        queue = []; heldKey = null; heldStart = null;
        confirmed = false; heldMs = 0;
        completing = false;
        render();
        updateDebug();
      }, 420); // 페이드아웃 대기
    }, 2600);
  }

  // ── 디버그 ──
  document.addEventListener('keydown', e => {
    if (e.key === 'd' || e.key === 'D') {
      debugMode = !debugMode;
      dbgEl.classList.toggle('visible', debugMode);
      if (debugMode) updateDebug();
    }
  });

  function updateDebug() {
    if (!debugMode) return;
    const total = queue.length;

    let h = `<div style="color:#ffd740;margin-bottom:3px">📝 편지 큐 (${total}/${MAX_QUEUE})</div>`;

    if (total === 0) {
      h += `<div class="dim">비어 있음</div>`;
    } else {
      queue.forEach((item, i) => {
        const slot = assignSlot(i, total);
        const ms   = item.holdMs != null ? Math.round(item.holdMs) + 'ms' : '진행중';
        const sf   = getSuffix(item.holdMs);
        h += `<div>[${i + 1}] <span class="gest">${item.gesture}</span> → <span class="slot">${slot}</span>  ${ms}  <span style="color:#ffd740">"${sf}"</span></div>`;
      });
    }

    if (heldKey) {
      const prog = confirmed ? '✓확정' : `${Math.round(heldMs)}ms…`;
      h += `<div style="margin-top:4px">홀드: <span class="held">${heldKey}</span> ${prog}</div>`;
    }

    if (completing) {
      h += `<div style="color:#69f0ae;margin-top:4px">엽서 표시 중</div>`;
    }

    dbgEl.innerHTML = h;
  }

  // ══ 공개 API ══
  return {
    // rawGesture: MediaPipe 카테고리명 or 커스텀명 or null
    update(rawGesture) {
      if (completing) return;

      const now    = performance.now();
      const mapped = rawGesture ? (GESTURE_MAP[rawGesture] ?? null) : null;

      // ── 제스처 변경 / 해제 ──
      if (mapped !== heldKey) {
        // 이전 홀드 → holdMs 확정
        if (confirmed && queue.length > 0) {
          const last = queue[queue.length - 1];
          if (last.gesture === heldKey && last.holdMs === null) {
            last.holdMs = heldMs;
            render(); // suffix 적용
          }
        }
        // 새 제스처 추적 시작
        heldKey   = mapped;
        heldStart = mapped ? now : null;
        confirmed = false;
        heldMs    = 0;

      } else if (heldKey) {
        // ── 같은 제스처 유지 ──
        const prevMs     = heldMs;
        heldMs           = now - heldStart;

        // 0.8s 도달 → 큐에 추가 시도
        if (!confirmed && heldMs >= HOLD_CONFIRM_MS) {
          const lastGesture = queue.length > 0 ? queue[queue.length - 1].gesture : null;

          if (heldKey !== lastGesture && queue.length < MAX_QUEUE) {
            // ✓ 추가
            queue.push({ gesture: heldKey, holdMs: heldMs });
            confirmed = true;
            render();
            resetIdle();

            if (queue.length >= MAX_QUEUE) {
              // 마지막 holdMs 반영 후 완성
              setTimeout(() => {
                const last = queue[queue.length - 1];
                if (last && last.holdMs != null) last.holdMs = heldMs;
                render();
                setTimeout(complete, 350);
              }, 550);
            }
          } else {
            confirmed = true; // 연속 중복 or 큐 꽉 참 — 무시, 재시도 없음
          }
        }

        // 큐 마지막 항목의 suffix 실시간 갱신 (임계값 넘을 때만 재렌더)
        if (confirmed && queue.length > 0) {
          const last = queue[queue.length - 1];
          if (last.gesture === heldKey) {
            const prevSuffix = getSuffix(last.holdMs);
            last.holdMs      = heldMs;
            if (getSuffix(last.holdMs) !== prevSuffix) render();
          }
        }
      }

      updateDebug();
    },

    reset() {
      clearTimeout(idleTimer);
      completing = false;
      queue = []; heldKey = null; heldStart = null;
      confirmed = false; heldMs = 0;
      render();
      updateDebug();
    },
  };
}
