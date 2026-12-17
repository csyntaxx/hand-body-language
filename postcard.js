// ═══════════════════════════════════════════════════════
//  postcard.js — 엽서 이미지 + 편지 문장을 합성해 dataURL로 돌려준다
//
//  composePostcard({ country, keys, lang }) → Promise<dataURL>
//    country : 'ja' | 'ko' | 'zh' | 'en'   (어느 나라 엽서 그림을 쓸지)
//    keys    : ['wave','fist','heart']      (손짓 3개, 순서 중요)
//    lang    : 'ja' | 'ko' | 'zh' | 'en'   (편지를 어느 언어로 쓸지)
//
//  엽서 PNG 하단에는 "きみに伝えたいこと" 같은 캡션이 그려져 있어서,
//  아래쪽 깨끗한 종이 띠를 복사해 캡션을 덮은 뒤 그 자리에 편지를 쓴다.
//  (캡션이 없는 엽서 그림으로 교체하면 COVER = null 로 바꾸세요)
// ═══════════════════════════════════════════════════════
import { GESTURES } from "./gestures.js";

export const COUNTRIES = [
  { id: "ja", img: "image/JAPAN.png",   back: "image/korea - back.png", label: { ja: "日本", ko: "일본", zh: "日本", en: "Japan" } },
  { id: "ko", img: "image/korea.png",   back: "image/japan - back.png", label: { ja: "韓国", ko: "한국", zh: "韩国", en: "Korea" } },
  { id: "zh", img: "image/china.png",   back: "image/china - back.png", label: { ja: "中国", ko: "중국", zh: "中国", en: "China" } },
  { id: "en", img: "image/usa.png",     back: "image/usa -back.png",    label: { ja: "アメリカ", ko: "미국", zh: "美国", en: "USA" } },
];

// 한/영: KyoboHandwriting2025, 일/중: KAWAIITEGAKIMOJI
export function getFontStack(lang) {
  if (lang === "ko" || lang === "en") return '"KyoboHandwriting2025","Gaegu",cursive';
  if (lang === "zh") return '"ZCOOL KuaiLe","Noto Sans SC",cursive'; // 중국어: 간체 손글씨체 (일본어 폰트엔 없는 글자 있음)
  return '"KAWAIITEGAKIMOJI","KTEGAKI","Ma Shan Zheng",cursive';
}
export const FONT_STACK = '"KyoboHandwriting2025","KAWAIITEGAKIMOJI","KTEGAKI","Gaegu","ZCOOL KuaiLe","Ma Shan Zheng",cursive';

// ── 엽서 원본 크기(474×632) 기준 좌표 ──
const SRC_W = 474, SRC_H = 632;
const SCALE = 4;
// 뒷면 엽서 가로줄(345·387·429) 바로 위, 첫 줄부터 한 줄씩 이어서
const TEXT  = { cx: 237, y: [339, 381, 423], maxW: 400, size: 18 };
const INK   = "#1A1A1A";

let fontReady = null;
function loadFonts() {
  if (fontReady) return fontReady;
  const url = new URL("./fonts/KTEGAKI.ttf", import.meta.url).href;
  const ff = new FontFace("KTEGAKI", `url("${url}")`);
  const kurl = new URL("./fonts/KyoboHandwriting2025.otf", import.meta.url).href;
  const kf = new FontFace("KyoboHandwriting2025", `url("${kurl}")`);
  fontReady = Promise.all([
    ff.load().then(f => document.fonts.add(f)).catch(() => {}),
    kf.load().then(f => document.fonts.add(f)).catch(() => {}),
  ]);
  return fontReady;
}
// 위 외 KyoboHandwriting2025는 위에서 로컬(fonts/)로, KAWAIITEGAKIMOJI는 HTML <link>로 로드됨

const imgCache = {};
function loadImg(src) {
  return (imgCache[src] ??= new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = src;
  }));
}

export function linesFor(keys, lang) {
  return keys.map((k, i) => GESTURES[k].lines[i][lang]);
}

function drawThin(g, t, x, y, thin, size) {   // 중국어(ZCOOL KuaiLe)는 굵어서 획을 안쪽으로 깎아 얇게
  if (!thin) { g.fillText(t, x, y); return; }
  const c = document.createElement("canvas"); c.width = g.canvas.width; c.height = g.canvas.height;
  const h = c.getContext("2d"); h.setTransform(g.getTransform());
  h.font = g.font; h.fillStyle = g.fillStyle; h.textAlign = g.textAlign; h.textBaseline = g.textBaseline;
  h.fillText(t, x, y);
  h.globalCompositeOperation = "destination-out"; h.lineJoin = "round"; h.lineWidth = size * 0.05; h.strokeText(t, x, y);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
}

export async function composePostcard({ country, keys, lang }) {
  const c = COUNTRIES.find(x => x.id === country) ?? COUNTRIES[0];
  const lines = linesFor(keys, lang);
  const fontStack = getFontStack(lang);
  // 뒷면 엽서 이미지 사용
  const [img] = await Promise.all([loadImg(c.back || c.img), loadFonts()]);
  // 글꼴 미리 로드 (CSS <link>로 선언된 웹폰트 + 로컬 KTEGAKI)
  await Promise.all([
    document.fonts.load(`${TEXT.size}px "KyoboHandwriting2025"`, lines.join("")),
    document.fonts.load(`${TEXT.size}px "KAWAIITEGAKIMOJI"`, lines.join("")),
    document.fonts.load(`${TEXT.size}px "KTEGAKI"`, lines.join("")),
    document.fonts.load(`${TEXT.size}px "Gaegu"`, lines.join("")),
    document.fonts.load(`${TEXT.size}px "Ma Shan Zheng"`, lines.join("")),
    document.fonts.load(`${TEXT.size}px "ZCOOL KuaiLe"`, lines.join("")),
    document.fonts.load(`300 ${TEXT.size}px "LXGW WenKai"`, lines.join("")),
  ]).catch(() => {});

  const cv = document.createElement("canvas");
  cv.width = SRC_W * SCALE; cv.height = SRC_H * SCALE;
  const g = cv.getContext("2d");
  g.scale(SCALE, SCALE);
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, SRC_W, SRC_H);

  // 편지 3줄 — 뒷면 가로줄 위에 맞춰서
  g.fillStyle = INK;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  lines.forEach((t, i) => {
    let size = TEXT.size;
    g.font = `${size}px ${fontStack}`;
    while (g.measureText(t).width > TEXT.maxW && size > 10) {
      size -= 1; g.font = `${size}px ${fontStack}`;
    }
    drawThin(g, t, TEXT.cx, TEXT.y[i], lang === "zh", size);
  });

  return cv.toDataURL("image/jpeg", 0.92);
}
