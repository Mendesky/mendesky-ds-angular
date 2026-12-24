/** 開頭佔保留字數的比例：開頭約 6 成、結尾約 4 成（名稱靠開頭認出是哪一家，靠結尾分出分公司、版本、副檔名） */
export const TRUNCATE_MIDDLE_HEAD_SHARE = 0.6;

/** 用字素（使用者看到的「一個字」）切：表情符號、組合字、國旗不會被切成兩半。舊瀏覽器沒有 Segmenter 時退回逐碼位 */
const segmenter: Intl.Segmenter | null =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }) : null;

let ctx: CanvasRenderingContext2D | null = null;
/** 檢查字型有沒有設成功用的記號字型（不會拿來量字） */
const UNSET_FONT = '1px monospace';

/**
 * 把量字用的 canvas 設成這個字型。設不上去回 false。
 * 字型設不上去（空字串、寫錯）時 canvas 不報錯、沿用上一次的字型，量出來是錯的。先設一個記號字型，
 * 設完還是記號就是沒設成功（2026-12-23 第一輪審查 C）
 */
function useFont(font: string): boolean {
  ctx ??= document.createElement('canvas').getContext('2d');
  if (!ctx) return false;
  ctx.font = UNSET_FONT;
  const unset = ctx.font;
  ctx.font = font;
  return ctx.font !== unset;
}

/** canvas 量到的字寬（px，小數）。字型設不上去、沒有 canvas 時回 null */
export function measureWidth(text: string, font: string): number | null {
  return useFont(font) ? ctx!.measureText(text).width : null;
}

/**
 * 畫好再量發現還超出時，下一輪的可用寬度：從「現在畫的字 canvas 量到多寬」扣掉超出的寬度，不是從上一輪的可用寬度扣。
 * 從上一輪扣，每輪只少超出的那一兩 px，不到一個字寬，裁出來的字不變，幾輪都修不好（2026-12-23 故障注入 F12a）
 */
export function nextAvailWidth(prevAvail: number, drawn: string, font: string, over: number): number {
  const w = measureWidth(drawn, font);
  return Math.min(prevAvail, w ?? prevAvail) - over - 0.5;
}

function graphemesOf(label: string): string[] {
  return segmenter ? Array.from(segmenter.segment(label), (s) => s.segment) : Array.from(label);
}

/**
 * 裁中間：保留開頭與結尾，中間換成一個「…」，剛好放進 maxWidth。放得下就原樣回傳。
 *
 * 為什麼用 canvas 量、不用 CSS：CSS 只能裁後面。用兩段 CSS 拼（開頭可縮＋結尾固定幾個字）時，
 * 「…」和結尾之間會空出最多一個字寬，看起來像名稱裡有空格（2026-12-21 原型比較）。
 * canvas 量字不排版、不觸發重排，二分搜尋保留幾個字，1000 個長名稱約 30ms。
 *
 * canvas 量到的可能比畫面上窄：畫面上逐字改用別的字型補（例如「…」），canvas 不一定一樣。
 * 所以呼叫端畫好之後要再量一次，還放不下就扣掉超出的寬度重裁（見 select 的 refit）。
 *
 * @param font CSS font 簡寫，取自要畫字的元素（fontOf(el)）。設不上去時原樣回傳
 * @param maxWidth 可用寬度（px，可以是小數）。≤0（還沒排版、被藏起來）時原樣回傳，交給 CSS 刪節號
 */
export function truncateMiddle(label: string, font: string, maxWidth: number, headShare = TRUNCATE_MIDDLE_HEAD_SHARE): string {
  if (maxWidth <= 0 || !label) return label;
  if (!useFont(font)) return label;
  const widthOf = (s: string): number => ctx!.measureText(s).width;
  if (widthOf(label) <= maxWidth) return label;

  const chars = graphemesOf(label);
  const build = (kept: number): string => {
    const head = Math.max(1, Math.ceil(kept * headShare));
    return chars.slice(0, head).join('') + '…' + chars.slice(chars.length - (kept - head)).join('');
  };
  // 窄到連「第一個字＋…」都放不下：照樣給這個，不回傳空字（文字層的 CSS 刪節號再切）
  let best = build(1);
  let lo = 2;
  let hi = chars.length - 1;
  while (lo <= hi) {
    const kept = (lo + hi) >> 1;
    const s = build(kept);
    if (widthOf(s) <= maxWidth) {
      best = s;
      lo = kept + 1;
    } else {
      hi = kept - 1;
    }
  }
  return best;
}

/**
 * 量字用的字型（CSS font 簡寫）。取 getComputedStyle(el).font；它是空字串時（祖先設了 font-variant-numeric、
 * font-feature-settings 這類會繼承、簡寫表達不了的屬性，Chromium、WebKit、Firefox 都是），改用各個字型屬性組出來。
 * 組出來的不含數字寬度這類變化，量到的可能跟畫面差一點，畫好後再量一次的保險會修正（2026-12-23 第一輪審查 C）
 */
export function fontOf(el: Element): string {
  const cs = getComputedStyle(el);
  if (cs.font) return cs.font;
  const caps = cs.fontVariantCaps === 'small-caps' ? 'small-caps ' : '';
  return `${cs.fontStyle} ${caps}${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
}

/** 看得到的字超出文字層多少才算超出（px）。小於這個當成量測的雜訊 */
export const OVERFLOW_EPSILON = 0.01;

/**
 * 元素排版上的寬度（小數 px，不受 transform 影響）：內容寬，與外框寬（含內距、框線）。
 * 不用 getBoundingClientRect：它量的是畫在畫面上的大小，算進祖先的 transform。清單打開時有縮放動畫
 * （從 0.95 倍放大），動畫中量到的寬會少 5%，放得下的名稱被裁掉（2026-12-23 測試抓到）。
 * 不用 clientWidth：它是整數，放得下的字差不到 1px 會被當成放不下。
 * getComputedStyle 的 width 是排好版的實際寬度（小數），不受 transform 影響
 */
function layoutWidths(el: HTMLElement): { content: number; border: number } {
  const cs = getComputedStyle(el);
  const px = (v: string): number => parseFloat(v) || 0;
  const extra = px(cs.paddingLeft) + px(cs.paddingRight) + px(cs.borderLeftWidth) + px(cs.borderRightWidth);
  const w = px(cs.width);
  return cs.boxSizing === 'border-box' ? { content: w - extra, border: w } : { content: w, border: w + extra };
}

/** 元素的內容寬度（小數 px，排版上的寬，不受 transform 影響）：外框減左右內距與框線 */
export function contentWidth(el: HTMLElement): number {
  return layoutWidths(el).content;
}

/**
 * 看得到的字比文字層寬多少（小數 px，排版上的寬；≤0＝放得下）。裁過的字量那個 aria-hidden 的 span，沒裁的量整段字。
 * 用小數量：scrollWidth、clientWidth 是整數，超出不到 1px 時看不出來，CSS 刪節號卻會再畫一個「…」、吃掉結尾。
 * 字寬只能從畫面上的大小量（Range、span 的 getBoundingClientRect），會算進 transform：除以文字層畫面上與排版上的比例換回來
 */
export function visibleOverflow(el: HTMLElement): number {
  const cut = el.querySelector<HTMLElement>(':scope > [aria-hidden="true"]:not(.select-status):not(.panel-status)');
  let width: number;
  if (cut) {
    width = cut.getBoundingClientRect().width;
  } else {
    const range = document.createRange();
    range.selectNodeContents(el);
    width = range.getBoundingClientRect().width;
  }
  const { content, border } = layoutWidths(el);
  const drawn = el.getBoundingClientRect().width;
  const scale = border > 0 && drawn > 0 ? drawn / border : 1;
  return width / scale - content;
}
