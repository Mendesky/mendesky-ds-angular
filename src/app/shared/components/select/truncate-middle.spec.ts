import { fontOf, measureWidth, nextAvailWidth, truncateMiddle, TRUNCATE_MIDDLE_HEAD_SHARE } from './truncate-middle';

// 量字的字型：Karma 的 Chrome 沒載 Noto Sans TC，會換成系統字型。這裡不比固定的像素，
// 一律用同一個 canvas、同一個字型量「裁完的字放不放得下」，換字型照樣成立
const FONT = '500 14px sans-serif';
const ctx = document.createElement('canvas').getContext('2d')!;
ctx.font = FONT;
const widthOf = (s: string): number => ctx.measureText(s).width;

const seg = new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' });
const graphemes = (s: string): string[] => Array.from(seg.segment(s), (x) => x.segment);

/** 裁過的字拆回「開頭」「結尾」兩段（以唯一的「…」為界） */
function split(result: string): { head: string[]; tail: string[] } {
  const i = result.indexOf('…');
  return { head: graphemes(result.slice(0, i)), tail: graphemes(result.slice(i + 1)) };
}

describe('truncateMiddle：裁中間', () => {
  const LONG = '示範國際貿易股份有限公司台北第一分公司';

  it('放得下：原樣回傳，不加「…」', () => {
    const label = '短名稱';
    expect(truncateMiddle(label, FONT, widthOf(label) + 1)).toBe(label);
    expect(truncateMiddle(label, FONT, widthOf(label))).toBe(label);
  });

  it('放不下：只有一個「…」，量起來不超過寬度，開頭與結尾都取自原字', () => {
    for (const max of [60, 100, 160, 200]) {
      const out = truncateMiddle(LONG, FONT, max);
      expect(out.split('…').length - 1).withContext(`寬 ${max}`).toBe(1);
      expect(widthOf(out)).withContext(`寬 ${max}`).toBeLessThanOrEqual(max);
      const { head, tail } = split(out);
      const all = graphemes(LONG);
      expect(head).withContext(`寬 ${max} 開頭`).toEqual(all.slice(0, head.length));
      expect(tail).withContext(`寬 ${max} 結尾`).toEqual(all.slice(all.length - tail.length));
      // 盡量多留：再多留一個字就放不下
      const k = head.length + tail.length;
      if (k < all.length - 1) {
        const h = Math.max(1, Math.ceil((k + 1) * TRUNCATE_MIDDLE_HEAD_SHARE));
        const more = all.slice(0, h).join('') + '…' + all.slice(all.length - (k + 1 - h)).join('');
        expect(widthOf(more)).withContext(`寬 ${max} 再多一個字`).toBeGreaterThan(max);
      }
    }
  });

  it('開頭約 6 成、結尾約 4 成（開頭字數＝保留字數×0.6 無條件進位）', () => {
    for (const max of [80, 120, 180]) {
      const { head, tail } = split(truncateMiddle(LONG, FONT, max));
      const k = head.length + tail.length;
      expect(head.length).withContext(`寬 ${max}`).toBe(Math.max(1, Math.ceil(k * TRUNCATE_MIDDLE_HEAD_SHARE)));
      expect(head.length).toBeGreaterThanOrEqual(tail.length);
    }
  });

  it('表情符號、組合字不會被切成兩半', () => {
    // 家庭表情（多個碼位用零寬連接字接起來）、e＋組合重音、國旗（兩個區域指示符）
    const label = '👨‍👩‍👧資料夾é名稱🇹🇼結尾👨‍👩‍👧é';
    const all = graphemes(label);
    for (let max = 20; max < widthOf(label); max += 7) {
      const out = truncateMiddle(label, FONT, max);
      if (out === label) continue;
      const { head, tail } = split(out);
      expect(head).withContext(`寬 ${max} 開頭`).toEqual(all.slice(0, head.length));
      expect(tail).withContext(`寬 ${max} 結尾`).toEqual(all.slice(all.length - tail.length));
    }
  });

  it('寬度 0 或負數（還沒排版、被藏起來）：原樣回傳，交給 CSS 刪節號', () => {
    expect(truncateMiddle(LONG, FONT, 0)).toBe(LONG);
    expect(truncateMiddle(LONG, FONT, -5)).toBe(LONG);
  });

  it('窄到連一個字加「…」都放不下：留第一個字＋「…」（不回傳空字）', () => {
    expect(truncateMiddle(LONG, FONT, 1)).toBe('示…');
  });

  // 第一輪審查 C（2026-12-23）：祖先設了會繼承的 font-variant-numeric 時，getComputedStyle(el).font 是空字串
  it('fontOf：font 簡寫是空字串時，用各個字型屬性組出量字用的字型', () => {
    const box = document.createElement('div');
    box.style.cssText = 'font-size: 20px; font-weight: 700; font-family: serif; font-variant-numeric: tabular-nums';
    const el = document.createElement('span');
    box.appendChild(el);
    document.body.appendChild(box);
    try {
      expect(getComputedStyle(el).font).withContext('這個情境下 font 簡寫確實是空的').toBe('');
      const f = fontOf(el);
      expect(f).toContain('20px');
      expect(f).toContain('700');
      expect(f).toContain('serif');
    } finally {
      box.remove();
    }
  });

  it('字型設不上去（空字串、寫錯）：原樣回傳交給 CSS 刪節號，不沿用上一次的字型量', () => {
    truncateMiddle('x', '40px serif', 1);
    // 可用寬度小到用記號字型（1px）量也放不下：沒檢查「設成功沒有」時會照記號字型去裁
    for (const max of [60, 5]) {
      expect(truncateMiddle(LONG, '', max)).withContext(`空字串，寬 ${max}`).toBe(LONG);
      expect(truncateMiddle(LONG, 'not a font', max)).withContext(`寫錯，寬 ${max}`).toBe(LONG);
    }
  });

  describe('畫好再量還超出：下一輪的可用寬度（2026-12-23 故障注入 F12a）', () => {
    it('從現在畫的字的寬度扣，不是從上一輪的可用寬度扣：下一輪一定少一個字以上', () => {
      const drawn = truncateMiddle(LONG, FONT, 190);
      const w = measureWidth(drawn, FONT)!;
      expect(w).toBeLessThan(190);
      const next = nextAvailWidth(190, drawn, FONT, 2);
      expect(next).toBeCloseTo(w - 2.5, 5);
      const again = truncateMiddle(LONG, FONT, next);
      expect(again.length).withContext(`「${drawn}」→「${again}」`).toBeLessThan(drawn.length);
    });

    it('字型設不上去：退回從上一輪的可用寬度扣', () => {
      expect(nextAvailWidth(190, '任何字', '', 2)).toBe(187.5);
    });
  });
});
