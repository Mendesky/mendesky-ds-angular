import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TabItem, TabsAppearance, TabsComponent } from './tabs.component';

/**
 * app-tabs 2026-12-28：頁籤從原生 button 換成 span role="tab"，加前置小標籤、全圓角小標籤、選中那顆的字可以反白，
 * 以及膠囊放在灰底上也過 WCAG（焦點框 calmblue/70、可以點的頁籤裡淺灰標籤字改深灰）。
 *
 * 換掉原生 button 之後，button 本來做掉的事（Enter 按下就選、空白鍵放開才選、按下不捲頁面、外層看到要略過、
 * 不繼承外層字型）改由元件自己做，這裡每一件各一條測試（Pattern 46）。
 * 真的滑鼠拖曳反白、三種瀏覽器的焦點，Karma 量不到，在 scripts/check-tabs-select.mjs 用 Playwright 量。
 */
@Component({
  standalone: true,
  imports: [TabsComponent],
  template: `
    <div class="frame" [style.background]="bg" [style.padding.px]="16">
      <app-tabs ariaLabel="資料分組" [items]="items" [value]="value" [appearance]="appearance"
        (valueChange)="value = $event; changes.push($event)"></app-tabs>
    </div>
  `,
})
class HostComponent {
  items: TabItem[] = [
    { value: 'a', label: '第一組' },
    { value: 'b', label: '第二組' },
    { value: 'c', label: '第三組', disabled: true },
    { value: 'd', label: '第四組' },
  ];
  value: string | number | null = 'a';
  appearance: TabsAppearance = 'pill';
  bg = '#ffffff';
  changes: Array<string | number> = [];
}

/** WCAG 2 相對亮度與對比 */
const parse = (c: string): number[] => (c.match(/[\d.]+/g) ?? []).map(Number);
const lum = ([r, g, b]: number[]) => {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** 任何 CSS 顏色字串（rgb()、color(srgb …)、系統色）換成 [r, g, b, a]：交給 canvas 解析，不自己 parse 各種寫法 */
const rgba = (c: string): number[] => {
  const x = document.createElement('canvas').getContext('2d')!;
  x.clearRect(0, 0, 1, 1);
  x.fillStyle = c;
  x.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = Array.from(x.getImageData(0, 0, 1, 1).data);
  return a === 0 ? [0, 0, 0, 0] : [r, g, b, a / 255];
};

/**
 * 系統色的代表色。沒開強制色彩時 ButtonText、CanvasText、HighlightText 都算成黑色，分不出用的是哪一個；
 * 攤平強制色彩規則時把每個系統色換成不同的代表色，斷言時比對代表色
 */
const SYS: Record<string, string> = {
  buttontext: 'rgb(1, 2, 3)', canvastext: 'rgb(4, 5, 6)', highlighttext: 'rgb(7, 8, 9)', highlight: 'rgb(10, 11, 12)',
  canvas: 'rgb(13, 14, 15)', graytext: 'rgb(16, 17, 18)', buttonface: 'rgb(19, 20, 21)', buttonborder: 'rgb(22, 23, 24)',
  linktext: 'rgb(25, 26, 27)', fieldtext: 'rgb(28, 29, 30)', field: 'rgb(31, 32, 33)', marktext: 'rgb(34, 35, 36)', mark: 'rgb(37, 38, 39)',
  selecteditemtext: 'rgb(40, 41, 42)', selecteditem: 'rgb(43, 44, 45)',
};
const SYS_WORD = new RegExp(`(?<![\\w-])(${Object.keys(SYS).join('|')})(?![\\w-])`, 'gi');
/** 只換宣告值裡的系統色，不動選擇器 */
const sentinel = (css: string) => css.replace(/:([^;{}]*)/g, (_, v: string) => `:${v.replace(SYS_WORD, k => SYS[k.toLowerCase()])}`);

/**
 * 模擬強制色彩模式的層疊：Karma 不在強制色彩模式，把每張樣式表裡 @media (forced-colors: active) 的規則攤平、
 * 照原本的順序放回去（系統色換成代表色），停用原本的樣式表，量完還原。量的是層疊後的結果，不只查規則存在
 */
const withForcedColors = (fn: () => void) => {
  const sheets = Array.from(document.styleSheets);
  const off: CSSStyleSheet[] = [];
  let text = '';
  for (const sh of sheets) {
    let rules: CSSRuleList;
    try { rules = sh.cssRules; } catch { continue; }
    for (const r of Array.from(rules)) {
      if (r instanceof CSSImportRule) continue;
      text += r instanceof CSSMediaRule && r.conditionText.includes('forced-colors: active')
        ? Array.from(r.cssRules).map(x => x.cssText).join('\n') : r.cssText;
      text += '\n';
    }
    if (!sh.disabled) { sh.disabled = true; off.push(sh); }
  }
  const flat = new CSSStyleSheet();
  // adoptedStyleSheets 讀出來是活的清單，要先複製一份，不然還原時攤平的樣式表還留在裡面
  const before = [...document.adoptedStyleSheets];
  try {
    // 換樣式表時字色會走 150ms 轉場，馬上量會量到轉場起點的舊顏色：攤平的樣式表裡關掉轉場
    flat.replaceSync(`${sentinel(text)}\n*, *::before, *::after { transition: none !important; }`);
    document.adoptedStyleSheets = [...before, flat];
    fn();
  } finally {
    document.adoptedStyleSheets = before;
    off.forEach(sh => (sh.disabled = false));
    // 換回來時字色又會從代表色轉場回去：直接跑完，後面的量測與測試看到的就是還原後的顏色
    document.getAnimations().forEach(x => x.finish());
  }
};

/** 半透明色 over 疊在 under 上 */
const over = (top: number[], under: number[]) => {
  const a = top[3] ?? 1;
  return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a));
};

describe('TabsComponent — span 頁籤、前置標籤、反白、灰底對比（2026-12-28）', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let el: HTMLElement;

  const tabs = () => Array.from(el.querySelectorAll<HTMLElement>('[role="tab"]'));
  const css = (n: Element) => getComputedStyle(n);
  const send = (target: HTMLElement, type: 'keydown' | 'keyup', k: string, init: KeyboardEventInit = {}) => {
    const ev = new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(ev);
    fixture.detectChanges();
    return ev;
  };
  /** 每次都重畫：一開始就是要量的樣子，不量到 150ms 轉場的中間色 */
  const render = (patch: Partial<HostComponent> = {}) => {
    fixture?.destroy();
    el?.remove();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    Object.assign(host, patch);
    el = fixture.nativeElement;
    el.style.display = 'block';
    el.style.fontSize = '14px';
    document.body.appendChild(el);
    fixture.detectChanges();
  };

  beforeEach(() => render());
  afterEach(() => {
    fixture.destroy();
    el.remove();
    window.getSelection()?.removeAllRanges();
  });

  describe('換掉原生 button：Enter、空白鍵、外層、表單、字型（Pattern 46）', () => {
    it('Enter：選中焦點所在的頁籤，擋掉預設；按住不放的連發不重複選', () => {
      render({ value: null });
      const t = tabs()[1];
      const held = send(t, 'keydown', 'Enter', { repeat: true });
      expect(host.changes).withContext('連發的 Enter 不選').toEqual([]);
      expect(held.defaultPrevented).toBeTrue();
      const ev = send(t, 'keydown', 'Enter');
      expect(ev.defaultPrevented).withContext('外層的 Enter 處理（例如表單換下一欄）看得到已處理').toBeTrue();
      expect(host.changes).toEqual(['b']);
      expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    });

    it('空白鍵：按下不選、擋掉預設（不捲頁面），放開才選；在 A 按下、在 B 放開不選 B', () => {
      render({ value: null });
      const down = send(tabs()[1], 'keydown', ' ');
      expect(down.defaultPrevented).withContext('按下不捲頁面').toBeTrue();
      expect(host.changes).withContext('按下時還不選').toEqual([]);
      send(tabs()[1], 'keyup', ' ');
      expect(host.changes).toEqual(['b']);
      send(tabs()[0], 'keydown', ' ');
      send(tabs()[3], 'keyup', ' ');
      expect(host.changes).withContext('在別顆放開').toEqual(['b']);
    });

    it('空白鍵按住時焦點離開：放開不選（同原生按鈕）；回來再按一次照常選', () => {
      render({ value: null });
      const t = tabs()[0];
      t.focus();
      send(t, 'keydown', ' ');
      t.dispatchEvent(new FocusEvent('blur'));
      t.focus();
      send(t, 'keyup', ' ');
      expect(host.changes).withContext('離開過，這次放開不算').toEqual([]);
      send(t, 'keydown', ' ');
      send(t, 'keyup', ' ');
      expect(host.changes).toEqual(['a']);
    });

    it('按住空白鍵移到另一顆：落在新那顆的連發不算按下，放開不選它', () => {
      render({ value: null });
      send(tabs()[0], 'keydown', ' ');
      tabs()[0].dispatchEvent(new FocusEvent('blur'));
      send(tabs()[1], 'keydown', ' ', { repeat: true });
      send(tabs()[1], 'keyup', ' ');
      expect(host.changes).toEqual([]);
    });

    it('空白鍵連發只記第一下；停用的頁籤按 Enter、空白鍵都不選', () => {
      render({ value: null });
      send(tabs()[1], 'keydown', ' ');
      send(tabs()[1], 'keydown', ' ', { repeat: true });
      send(tabs()[1], 'keyup', ' ');
      expect(host.changes).toEqual(['b']);
      send(tabs()[2], 'keydown', 'Enter');
      send(tabs()[2], 'keydown', ' ');
      send(tabs()[2], 'keyup', ' ');
      expect(host.changes).withContext('停用').toEqual(['b']);
    });

    it('頁籤放在 form 裡：按 Enter、空白鍵、點擊都不送出表單', () => {
      const form = document.createElement('form');
      let submits = 0;
      form.addEventListener('submit', e => { submits++; e.preventDefault(); });
      el.parentElement!.insertBefore(form, el);
      form.appendChild(el);
      host.value = null;
      fixture.detectChanges();
      send(tabs()[1], 'keydown', 'Enter');
      send(tabs()[3], 'keydown', ' ');
      send(tabs()[3], 'keyup', ' ');
      tabs()[0].click();
      expect(submits).toBe(0);
      form.remove();
    });

    it('不繼承外層字型：外層粗體、字距、靠右、全大寫、縮排時，頁籤字重、寬度跟一般外層一樣', () => {
      for (const appearance of ['underline', 'pill'] as const) {
        render({ appearance, items: [{ value: 'a', label: 'Tab 1010' }, { value: 'b', label: 'Tab 2468' }] });
        const plain = tabs().map(t => ({ w: t.getBoundingClientRect().width, fw: css(t).fontWeight }));
        Object.assign(el.style, { fontWeight: '700', letterSpacing: '3px', wordSpacing: '6px', textAlign: 'right',
          textTransform: 'uppercase', textIndent: '20px', fontStyle: 'italic', textShadow: '1px 1px red',
          fontVariant: 'small-caps oldstyle-nums slashed-zero', fontFeatureSettings: '"smcp" 1, "onum" 1, "tnum" 1, "zero" 1',
          fontStretch: 'condensed', fontKerning: 'none' });
        fixture.detectChanges();
        tabs().forEach((t, i) => {
          expect(t.getBoundingClientRect().width).withContext(`${appearance} 第 ${i + 1} 顆寬度`).toBeCloseTo(plain[i].w, 1);
          expect(css(t).fontWeight).withContext(`${appearance} 第 ${i + 1} 顆字重`).toBe(plain[i].fw);
          expect(css(t).fontStyle).toBe('normal');
          expect(css(t).textTransform).toBe('none');
          expect(css(t).textShadow).toBe('none');
          expect(css(t).fontVariantCaps).toBe('normal');
          expect(css(t).fontVariantNumeric).withContext('數字的字形（舊式、零加斜線）').toBe('normal');
          expect(css(t).fontFeatureSettings).toBe('normal');
          expect(css(t).fontStretch).toBe('100%');
          expect(css(t).fontKerning).toBe('auto');
        });
      }
    });

    it('強制色彩：頁籤字色是 ButtonText，跟原生按鈕一樣（模擬強制色彩的層疊後量）', () => {
      const want = rgba(SYS['buttontext']);
      for (const appearance of ['underline', 'pill'] as const) {
        render({ appearance, items: [{ value: 'a', label: '第一組' }, { value: 'b', label: '第二組' }, { value: 'c', label: '第三組' }] });
        const before = css(tabs()[1]).color;
        withForcedColors(() => expect(rgba(css(tabs()[1]).color)).withContext(`${appearance} 沒選中`).toEqual(want));
        expect(css(tabs()[1]).color).withContext('量完還原').toBe(before);
      }
    });
  });

  describe('反白：只有選中的那顆（使用者 12-28 選 A）', () => {
    const userSelect = (n: Element) => {
      const s = css(n) as CSSStyleDeclaration & { webkitUserSelect?: string };
      return s.userSelect || s.webkitUserSelect || '';
    };

    it('選中的頁籤 user-select: text、游標 auto（字上是 I 字形）；沒選中的 none、手指；停用的 none、not-allowed', () => {
      expect(userSelect(tabs()[0])).toBe('text');
      expect(css(tabs()[0]).cursor).toBe('auto');
      expect(userSelect(tabs()[1])).toBe('none');
      expect(css(tabs()[1]).cursor).toBe('pointer');
      expect(userSelect(tabs()[2])).toBe('none');
      expect(css(tabs()[2]).cursor).toBe('not-allowed');
      host.value = 'b';
      fixture.detectChanges();
      expect(userSelect(tabs()[0])).withContext('換選中之後，原本那顆不能反白').toBe('none');
      expect(userSelect(tabs()[1])).toBe('text');
    });

    it('底線外觀也一樣：選中的 user-select: text、游標 auto；沒選中的 none、手指；停用的 none', () => {
      render({ appearance: 'underline' });
      expect(userSelect(tabs()[0])).toBe('text');
      expect(css(tabs()[0]).cursor).toBe('auto');
      expect(userSelect(tabs()[1])).toBe('none');
      expect(css(tabs()[1]).cursor).toBe('pointer');
      expect(userSelect(tabs()[2])).toBe('none');
    });

    it('頁籤列本身（空隙、內距）不能反白，兩種外觀都一樣；選中那顆照常可以（2026-12-29：Firefox 在空白處點兩下會跳去選中那顆選一個詞）', () => {
      const list = el.querySelector('.tabs__list') as HTMLElement;
      expect(userSelect(list)).withContext('膠囊').toBe('none');
      expect(userSelect(tabs()[0])).withContext('膠囊選中那顆').toBe('text');
      render({ appearance: 'underline' });
      expect(userSelect(el.querySelector('.tabs__list') as HTMLElement)).withContext('底線').toBe('none');
      expect(userSelect(tabs()[0])).withContext('底線選中那顆').toBe('text');
    });

    it('報讀用的看不見的逗號不能反白，複製出來沒有逗號', () => {
      render({
        value: 'a',
        items: [{ value: 'a', label: '名稱甲', prefixTags: [{ text: '90000001', color: 'White', shape: 'round' }], tags: [{ text: '草稿', color: 'LightWhite' }] }],
      });
      const t = tabs()[0];
      t.querySelectorAll('.tabs__sr').forEach(c => expect(userSelect(c)).toBe('none'));
      const range = document.createRange();
      range.selectNodeContents(t);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      const copied = sel.toString();
      expect(copied).toContain('90000001');
      expect(copied).toContain('名稱甲');
      expect(copied).not.toContain('，');
    });

    it('選中的頁籤裡已經有反白的字時點它：不發 valueChange，反白還在', () => {
      const t = tabs()[0];
      const range = document.createRange();
      range.selectNodeContents(t.querySelector('.tabs__label')!);
      // 先清掉：隨機順序下，前面的 spec 檔可能留著反白，addRange 會被忽略或接到舊的反白後面
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      t.click();
      fixture.detectChanges();
      expect(host.changes).toEqual([]);
      expect(window.getSelection()!.toString()).toBe('第一組');
    });

    it('沒選中的頁籤連點：第一下切過去，同一串後面幾下擋掉預設（不選字）；本來就選中的照常可以點兩下選字', () => {
      const down = (t: HTMLElement, detail: number) => {
        const ev = new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail });
        t.dispatchEvent(ev);
        fixture.detectChanges();
        return ev.defaultPrevented;
      };
      expect(down(tabs()[1], 1)).withContext('第一下不擋：要讓焦點過去').toBeFalse();
      tabs()[1].click();
      fixture.detectChanges();
      expect(host.value).toBe('b');
      expect(down(tabs()[1], 2)).withContext('第二下').toBeTrue();
      expect(down(tabs()[1], 3)).withContext('第三下').toBeTrue();
      expect(down(tabs()[1], 1)).withContext('新的一串從選中的這顆開始').toBeFalse();
      expect(down(tabs()[1], 2)).withContext('本來就選中：點兩下照常選字').toBeFalse();
      expect(down(tabs()[0], 1)).toBeFalse();
      expect(down(tabs()[3], 2)).withContext('連點的後幾下落在另一顆：不是同一顆，不擋').toBeFalse();
    });

    it('連點的第一下按在頁籤之間的空隙：上一串記下的那顆清掉，選中的頁籤照常點兩下選字（12-28 第二輪審查 N1）', () => {
      const down = (t: HTMLElement, detail: number) => {
        const ev = new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail });
        t.dispatchEvent(ev);
        fixture.detectChanges();
        return ev.defaultPrevented;
      };
      down(tabs()[1], 1);
      tabs()[1].click();
      fixture.detectChanges();
      expect(down(tabs()[1], 2)).withContext('前提：上一串記下第 2 顆').toBeTrue();
      const list = el.querySelector('.tabs__list') as HTMLElement;
      expect(down(list, 1)).withContext('第一下在空隙').toBeFalse();
      expect(down(tabs()[1], 2)).withContext('第二下在選中的第 2 顆：不擋，照常選字').toBeFalse();
    });

    it('同一串連點跨到隔壁：第一下第 2 顆、後兩下第 3 顆，第三下擋掉（12-28 第二輪審查 N2）', () => {
      render({ items: [{ value: 'a', label: '第一組' }, { value: 'b', label: '第二組' }, { value: 'c', label: '第三組' }] });
      const press = (i: number, detail: number) => {
        const ev = new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail });
        tabs()[i].dispatchEvent(ev);
        tabs()[i].click();
        fixture.detectChanges();
        return ev.defaultPrevented;
      };
      expect(press(1, 1)).toBeFalse();
      expect(press(2, 2)).withContext('第二下落在沒選中的第 3 顆：不用擋，它還不能反白').toBeFalse();
      expect(host.value).toBe('c');
      expect(press(2, 3)).withContext('第三下落在剛切過去的第 3 顆').toBeTrue();
    });

    it('換到別顆後，原本那顆裡還留著反白的字：點它照樣切回去（不能反白的頁籤點了就是切換）', () => {
      const range = document.createRange();
      range.selectNodeContents(tabs()[0].querySelector('.tabs__label')!);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      expect(window.getSelection()!.toString()).withContext('前提：原本那顆裡有反白的字').toBe('第一組');
      host.value = 'b';
      fixture.detectChanges();
      tabs()[0].click();
      fixture.detectChanges();
      expect(host.changes).toEqual(['a']);
    });
  });

  describe('前置小標籤、全圓角', () => {
    const items: TabItem[] = [
      { value: 'a', label: '晨光', prefixTags: [{ text: '90000001', color: 'White', shape: 'round' }] },
      { value: 'b', label: '青松', prefixTags: [{ text: '90000002', color: 'White', shape: 'round' }], tags: [{ text: '草稿', color: 'LightWhite', shape: 'round' }] },
      { value: 'c', label: '遠山', prefixTags: [{ text: '90000003', color: 'White' }] },
      { value: 'd', label: '沒有標籤' },
      { value: 'e', label: '停用', disabled: true, prefixTags: [{ text: '90000005', color: 'White', shape: 'round' }], tags: [{ text: '未定', color: 'LightWhite' }] },
    ];
    beforeEach(() => render({ items, value: 'a' }));

    it('前置標籤畫在名稱前面，XXS；沒給 prefixTags 的頁籤名稱前面不留空位', () => {
      const t = tabs()[1];
      const pre = t.querySelector('app-label')!;
      const name = t.querySelector('.tabs__label')!;
      expect(pre.textContent!.trim()).toBe('90000002');
      expect(pre.querySelector('.label--xxs')).not.toBeNull();
      expect(pre.getBoundingClientRect().right).toBeLessThanOrEqual(name.getBoundingClientRect().left);
      const plain = tabs()[3];
      const s = css(plain);
      const gap = plain.querySelector('.tabs__label')!.getBoundingClientRect().left - plain.getBoundingClientRect().left;
      expect(gap).withContext('名稱左邊到頁籤左緣＝框＋內距').toBeCloseTo(parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft), 1);
    });

    it('報讀順序跟畫面一樣：前置標籤、逗號、名稱、逗號、後面的標籤', () => {
      expect((tabs()[1].textContent ?? '').replace(/\s+/g, '')).toBe('90000002，青松，草稿');
      const first = tabs()[1].querySelector('app-label')!;
      expect(first.nextElementSibling!.classList).withContext('前置標籤後面接逗號').toContain('tabs__sr');
    });

    it('shape round 傳給 app-label：前面、後面兩個位置都是全圓角；沒給 shape 是圓角 4px', () => {
      const radius = (n: Element) => css(n.querySelector('.label')!).borderTopLeftRadius;
      const [pre, post] = Array.from(tabs()[1].querySelectorAll('app-label'));
      expect(radius(pre)).toBe('999px');
      expect(radius(post)).toBe('999px');
      expect(radius(tabs()[2].querySelector('app-label')!)).toBe('4px');
    });

    it('第一個前置標籤是全圓角：標籤離頁籤外緣左、上都是 4px，兩個圓弧同心；方角的照一般內距', () => {
      for (const i of [0, 1]) {
        const t = tabs()[i].getBoundingClientRect();
        const l = tabs()[i].querySelector('.label')!.getBoundingClientRect();
        expect(l.left - t.left).withContext(`第 ${i + 1} 顆左`).toBeCloseTo(4, 1);
        expect(l.top - t.top).withContext(`第 ${i + 1} 顆上`).toBeCloseTo(4, 1);
      }
      const sq = tabs()[2];
      expect(sq.querySelector('.label')!.getBoundingClientRect().left - sq.getBoundingClientRect().left)
        .toBeCloseTo(parseFloat(css(sq).borderLeftWidth) + parseFloat(css(sq).paddingLeft), 1);
    });

    it('底線外觀：全圓角前置標籤不縮內距（同心只是膠囊的事）', () => {
      render({ items, value: 'a', appearance: 'underline' });
      const t = tabs()[1];
      expect(t.querySelector('.label')!.getBoundingClientRect().left - t.getBoundingClientRect().left)
        .toBeCloseTo(parseFloat(css(t).paddingLeft), 1);
    });

    for (const appearance of ['pill', 'underline'] as const) {
      it(`停用頁籤裡前面、後面的標籤都變淡 50%；平常、選中的不變（${appearance === 'pill' ? '膠囊' : '底線'}外觀）`, () => {
        render({ items, value: 'a', appearance });
        const op = (i: number) => Array.from(tabs()[i].querySelectorAll('app-label')).map(n => css(n).opacity);
        expect(op(4)).toEqual(['0.5', '0.5']);
        expect(op(0)).toEqual(['1']);
        expect(op(1)).toEqual(['1', '1']);
      });
    }

    it('同心內距只看第一個前置標籤：第一個方角、第二個全圓角時照一般內距', () => {
      render({ items: [{ value: 'a', label: '甲', prefixTags: [{ text: '90000001', color: 'White' }, { text: '90000002', color: 'White', shape: 'round' }] }], value: null });
      const t = tabs()[0];
      expect(t.classList).not.toContain('tabs__tab--lead-round');
      expect(t.querySelector('.label')!.getBoundingClientRect().left - t.getBoundingClientRect().left)
        .toBeCloseTo(parseFloat(css(t).borderLeftWidth) + parseFloat(css(t).paddingLeft), 1);
      expect(parseFloat(css(t).paddingLeft)).toBe(12);
    });

    it('選中＋鍵盤焦點：前面是全圓角標籤時框畫在頁籤外面、留 1px、calmblue/70（12-28 審查）；前面是方角或沒有標籤時白框往內 4px', () => {
      tabs()[0].focus();
      expect(css(tabs()[0]).outlineOffset).toBe('1px');
      expect(css(tabs()[0]).outlineColor).toBe('rgb(41, 128, 171)');
      expect(css(tabs()[0]).outlineWidth).toBe('2px');
      render({ items, value: 'c' });
      tabs()[2].focus();
      expect(css(tabs()[2]).outlineOffset).toBe('-4px');
      render({ items, value: 'd' });
      tabs()[3].focus();
      expect(css(tabs()[3]).outlineOffset).toBe('-4px');
    });

    it('選中＋全圓角前置標籤的焦點框：伸出頁籤 3px，不碰到隔壁頁籤、不超出頁籤列內距；白底、#e7e7e7、#f3f4f7 對托盤都 ≥ 3:1', () => {
      for (const [bg, want] of [['#ffffff', 4.4], ['#e7e7e7', 3.63], ['#f3f4f7', 4.04]] as const) {
        render({ items, value: 'a', bg });
        const t = tabs()[0];
        t.focus();
        const reach = parseFloat(css(t).outlineOffset) + parseFloat(css(t).outlineWidth);
        const r = t.getBoundingClientRect();
        const next = tabs()[1].getBoundingClientRect();
        const list = el.querySelector('.tabs__list') as HTMLElement;
        const lr = list.getBoundingClientRect();
        expect(r.right + reach).withContext('不碰到隔壁').toBeLessThan(next.left);
        expect(r.left - reach).withContext('左邊在頁籤列裡（不被裁）').toBeGreaterThanOrEqual(lr.left);
        expect(r.top - reach).withContext('上面在頁籤列裡').toBeGreaterThanOrEqual(lr.top);
        const page = parse(bg.replace(/#(..)(..)(..)/, (_, x, y, z) => `${parseInt(x, 16)},${parseInt(y, 16)},${parseInt(z, 16)}`));
        const tray = over(parse(css(el.querySelector('.tabs')!).backgroundColor), page);
        const k = ratio(parse(css(t).outlineColor), tray);
        expect(k).withContext(bg).toBeGreaterThanOrEqual(3);
        expect(+k.toFixed(2)).withContext(bg).toBeCloseTo(want, 1);
      }
    });

    it('最後一顆選中＋全圓角前置標籤：焦點框伸出去 3px，右邊還在頁籤列裡（不被裁）', () => {
      render({ items: [...items.slice(0, 4), { value: 'f', label: '最後', prefixTags: [{ text: '90000006', color: 'White', shape: 'round' }] }], value: 'f' });
      const t = tabs()[4];
      t.focus();
      const reach = parseFloat(css(t).outlineOffset) + parseFloat(css(t).outlineWidth);
      expect(reach).withContext('前提：框畫在外面').toBe(3);
      const lr = (el.querySelector('.tabs__list') as HTMLElement).getBoundingClientRect();
      const vr = (el.querySelector('.tabs__viewport') as HTMLElement).getBoundingClientRect();
      const r = t.getBoundingClientRect();
      expect(r.right + reach).withContext('右邊在頁籤列裡').toBeLessThanOrEqual(lr.right);
      expect(r.right + reach).withContext('右邊在可視區裡').toBeLessThanOrEqual(vr.right);
      expect(r.bottom + reach).withContext('下面在頁籤列裡').toBeLessThanOrEqual(lr.bottom);
    });

    it('強制色彩：選中＋全圓角前置標籤的焦點框是 CanvasText（框在托盤上；模擬強制色彩的層疊後量）', () => {
      tabs()[0].focus();
      withForcedColors(() => {
        expect(rgba(css(tabs()[0]).outlineColor)).withContext('全圓角：托盤上的字色').toEqual(rgba(SYS['canvastext']));
      });
      render({ items, value: 'c' });
      tabs()[2].focus();
      withForcedColors(() => {
        expect(rgba(css(tabs()[2]).outlineColor)).withContext('方角：頁籤裡的 HighlightText').toEqual(rgba(SYS['highlighttext']));
      });
    });

    it('有前置標籤時底座高度不變（46px，字級 14px）', () => {
      expect((el.querySelector('.tabs') as HTMLElement).getBoundingClientRect().height).toBeCloseTo(46, 0);
    });
  });

  describe('灰底也過 WCAG（使用者 12-28 選焦點框 B、淺灰字 A）', () => {
    const tagged: TabItem[] = [
      { value: 'a', label: '選中', tags: [{ text: '草稿', color: 'LightWhite' }] },
      { value: 'b', label: '可以點', tags: [{ text: '草稿', color: 'LightWhite' }, { text: '已封存', color: 'White', shape: 'round' }] },
      { value: 'c', label: '停用', disabled: true, tags: [{ text: '未定', color: 'LightWhite' }] },
    ];
    const tagText = (i: number, k = 0) => css(tabs()[i].querySelectorAll('.label__text')[k]).color;

    it('可以點、沒選中的頁籤裡 LightWhite 字是 #686868；停用的維持 #939393 再變淡 50%；選中的是白色', () => {
      render({ items: tagged, value: 'a' });
      expect(tagText(1)).withContext('可以點').toBe('rgb(104, 104, 104)');
      expect(tagText(2)).withContext('停用').toBe('rgb(147, 147, 147)');
      expect(css(tabs()[2].querySelector('app-label')!).opacity).toBe('0.5');
      expect(tagText(0)).withContext('選中').toBe('rgb(255, 255, 255)');
      expect(tagText(1, 1)).withContext('White 標籤不受影響').toBe('rgb(104, 104, 104)');
    });

    it('底線外觀不改：沒選中的 LightWhite 字維持 #939393、焦點框維持 #3a9ccd', () => {
      render({ items: tagged, value: 'a', appearance: 'underline' });
      expect(tagText(1)).toBe('rgb(147, 147, 147)');
      tabs()[1].focus();
      expect(css(tabs()[1]).outlineColor).toBe('rgb(58, 156, 205)');
    });

    for (const [name, bg, ring] of [['白底', '#ffffff', 4.4], ['灰底 #e7e7e7', '#e7e7e7', 3.63]] as const) {
      it(`${name}：沒選中焦點框 ≥ 3:1（${ring}），名稱與可以點的頁籤裡所有標籤字 ≥ 4.5:1`, () => {
        render({ items: tagged, value: 'a', bg });
        const page = parse(bg.replace(/#(..)(..)(..)/, (_, r, g, b) => `${parseInt(r, 16)},${parseInt(g, 16)},${parseInt(b, 16)}`));
        const trayBg = parse(css(el.querySelector('.tabs')!).backgroundColor);
        const tray = over(trayBg, page);
        tabs()[1].focus();
        const ringRatio = ratio(parse(css(tabs()[1]).outlineColor), tray);
        expect(ringRatio).withContext('焦點框').toBeGreaterThanOrEqual(3);
        expect(+ringRatio.toFixed(2)).toBeCloseTo(ring, 1);
        expect(ratio(parse(css(tabs()[1]).color), tray)).withContext('名稱').toBeGreaterThanOrEqual(4.5);
        expect(ratio(parse(tagText(1)), tray)).withContext('LightWhite 標籤字').toBeGreaterThanOrEqual(4.5);
        const whiteLabel = tabs()[1].querySelectorAll('.label')[1];
        expect(css(whiteLabel).borderTopLeftRadius).withContext('量的是全圓角的 White 標籤').toBe('999px');
        const whiteBg = parse(css(whiteLabel).backgroundColor);
        expect(ratio(parse(tagText(1, 1)), whiteBg)).withContext('White 標籤字對自己的白底').toBeGreaterThanOrEqual(4.5);
      });
    }
  });

  describe('選中頁籤的反白顏色（使用者 12-28 選 B）', () => {
    const items: TabItem[] = [
      { value: 'a', label: '晨光', prefixTags: [{ text: '90000001', color: 'White', shape: 'round' }], tags: [{ text: '草稿', color: 'LightWhite', shape: 'round' }] },
      { value: 'b', label: '青松', prefixTags: [{ text: '90000002', color: 'White' }] },
    ];
    const sel = (n: Element) => getComputedStyle(n, '::selection');
    const CALM20 = [199, 236, 255];
    const TITLE = [28, 28, 46];
    beforeEach(() => render({ items, value: 'a' }));

    // Chrome 讓裡面的元素沿用外層的反白顏色，拿掉小標籤那條規則這裡照樣過；Safari、Firefox 不會沿用，
    // 小標籤的反白在 scripts/check-tabs-select.mjs 用 WebKit、Firefox 的實際畫面量
    it('膠囊選中那顆：名稱、前置標籤、後置標籤的字反白都是 calmblue/20 底、標題色字', () => {
      const t = tabs()[0];
      for (const [what, n] of [
        ['名稱', t.querySelector('.tabs__label')!],
        ['前置標籤', t.querySelectorAll('app-label .label__text')[0]],
        ['後置標籤', t.querySelectorAll('app-label .label__text')[1]],
      ] as const) {
        const bg = rgba(sel(n).backgroundColor);
        expect(bg.slice(0, 3).map(Math.round)).withContext(`${what} 反白底`).toEqual(CALM20);
        expect(rgba(sel(n).color).slice(0, 3)).withContext(`${what} 反白字（不是選中頁籤換掉的白字）`).toEqual(TITLE);
      }
    });

    it('反白底 99% 不透明：完全不透明的反白底 Safari 會調淡成灰；也不能太透明（疊在深灰上會變暗）', () => {
      const a = rgba(sel(tabs()[0].querySelector('.tabs__label')!).backgroundColor)[3];
      expect(a).toBeLessThan(1);
      expect(a).toBeGreaterThanOrEqual(0.98);
    });

    it('對比：名稱疊在深灰頁籤上、標籤字疊在白標籤上，反白後都 ≥ 4.5:1', () => {
      const t = tabs()[0];
      const label = t.querySelector('.tabs__label')!;
      const visible = over(rgba(sel(label).backgroundColor), rgba(css(t).backgroundColor));
      expect(ratio(rgba(sel(label).color), visible)).withContext('名稱').toBeGreaterThanOrEqual(4.5);
      const tag = t.querySelector('app-label .label__text')!;
      const tagBg = rgba(css(t.querySelector('app-label .label')!).backgroundColor);
      expect(ratio(rgba(sel(tag).color), over(rgba(sel(tag).backgroundColor), tagBg))).withContext('前置標籤').toBeGreaterThanOrEqual(4.5);
    });

    it('只改膠囊選中那顆：沒選中的膠囊頁籤、底線外觀選中的頁籤都是瀏覽器預設', () => {
      const def = rgba(sel(document.body).backgroundColor);
      expect(rgba(sel(tabs()[1].querySelector('.tabs__label')!).backgroundColor)).withContext('沒選中').toEqual(def);
      render({ items, value: 'a', appearance: 'underline' });
      expect(rgba(sel(tabs()[0].querySelector('.tabs__label')!).backgroundColor)).withContext('底線選中').toEqual(def);
    });

    it('強制色彩：反白改用系統色 Canvas 底、CanvasText 字，不用寫死的淺藍（選中的頁籤設了 forced-color-adjust: none，不設會照樣是淺藍；模擬層疊後量）', () => {
      const before = css(tabs()[0]).outlineColor + css(tabs()[0]).color;
      withForcedColors(() => {
        const label = tabs()[0].querySelector('.tabs__label')!;
        expect(rgba(sel(label).backgroundColor)).toEqual(rgba(SYS['canvas']));
        expect(rgba(sel(label).color)).toEqual(rgba(SYS['canvastext']));
      });
      expect(css(tabs()[0]).outlineColor + css(tabs()[0]).color).withContext('量完還原：攤平的樣式表不能留下來').toBe(before);
      expect(document.adoptedStyleSheets.length).withContext('量完還原').toBe(0);
    });
  });
});
