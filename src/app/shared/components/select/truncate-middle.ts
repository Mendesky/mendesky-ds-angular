/** 開頭佔保留字數的比例：開頭約 6 成、結尾約 4 成（名稱靠開頭認出是哪一家，靠結尾分出分公司、版本、副檔名） */
export const TRUNCATE_MIDDLE_HEAD_SHARE = 0.6;

/** 用字素（使用者看到的「一個字」）切：表情符號、組合字、國旗不會被切成兩半。舊瀏覽器沒有 Segmenter 時退回逐碼位 */
const segmenter: Intl.Segmenter | null =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }) : null;

let ctx: CanvasRenderingContext2D | null = null;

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
 * @param font CSS font 簡寫，取自要畫字的元素（getComputedStyle(el).font）
 * @param maxWidth 可用寬度（px）。≤0（還沒排版、被藏起來）時原樣回傳，交給 CSS 刪節號
 */
export function truncateMiddle(label: string, font: string, maxWidth: number, headShare = TRUNCATE_MIDDLE_HEAD_SHARE): string {
  if (maxWidth <= 0 || !label) return label;
  ctx ??= document.createElement('canvas').getContext('2d');
  if (!ctx) return label;
  ctx.font = font;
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
