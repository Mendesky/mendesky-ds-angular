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
        render({ appearance, items: [{ value: 'a', label: 'Tab one' }, { value: 'b', label: 'Tab two' }] });
        const plain = tabs().map(t => ({ w: t.getBoundingClientRect().width, fw: css(t).fontWeight }));
        Object.assign(el.style, { fontWeight: '700', letterSpacing: '3px', wordSpacing: '6px', textAlign: 'right',
          textTransform: 'uppercase', textIndent: '20px', fontStyle: 'italic', textShadow: '1px 1px red' });
        fixture.detectChanges();
        tabs().forEach((t, i) => {
          expect(t.getBoundingClientRect().width).withContext(`${appearance} 第 ${i + 1} 顆寬度`).toBeCloseTo(plain[i].w, 1);
          expect(css(t).fontWeight).withContext(`${appearance} 第 ${i + 1} 顆字重`).toBe(plain[i].fw);
          expect(css(t).fontStyle).toBe('normal');
          expect(css(t).textTransform).toBe('none');
          expect(css(t).textShadow).toBe('none');
        });
      }
    });

    it('強制色彩：頁籤字色寫死 ButtonText，跟原生按鈕一樣（Karma 不在強制色彩模式，查規則本身）', () => {
      const rules: CSSStyleRule[] = [];
      const walk = (list: CSSRuleList, media: string) => {
        for (const r of Array.from(list)) {
          if (r instanceof CSSMediaRule) walk(r.cssRules, r.conditionText);
          else if (r instanceof CSSStyleRule && media.includes('forced-colors: active') && tabs()[1].matches(r.selectorText)) rules.push(r);
        }
      };
      for (const s of Array.from(document.styleSheets)) { try { walk(s.cssRules, ''); } catch { /* 跨網域 */ } }
      expect(rules.some(r => r.style.color.toLowerCase() === 'buttontext')).toBeTrue();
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
      window.getSelection()!.addRange(range);
      t.click();
      fixture.detectChanges();
      expect(host.changes).toEqual([]);
      expect(window.getSelection()!.toString()).toBe('第一組');
    });

    it('換到別顆後，原本那顆裡還留著反白的字：點它照樣切回去（不能反白的頁籤點了就是切換）', () => {
      const range = document.createRange();
      range.selectNodeContents(tabs()[0].querySelector('.tabs__label')!);
      window.getSelection()!.addRange(range);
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

    it('停用頁籤裡前面、後面的標籤都變淡 50%；平常、選中的不變', () => {
      const op = (i: number) => Array.from(tabs()[i].querySelectorAll('app-label')).map(n => css(n).opacity);
      expect(op(4)).toEqual(['0.5', '0.5']);
      expect(op(0)).toEqual(['1']);
      expect(op(1)).toEqual(['1', '1']);
    });

    it('選中＋鍵盤焦點：前面是全圓角標籤時白框往內 2px（不黏在白標籤上）；前面是方角或沒有標籤時往內 4px', () => {
      tabs()[0].focus();
      expect(css(tabs()[0]).outlineOffset).toBe('-2px');
      expect(css(tabs()[0]).outlineColor).toBe('rgb(255, 255, 255)');
      render({ items, value: 'c' });
      tabs()[2].focus();
      expect(css(tabs()[2]).outlineOffset).toBe('-4px');
      render({ items, value: 'd' });
      tabs()[3].focus();
      expect(css(tabs()[3]).outlineOffset).toBe('-4px');
    });

    it('有前置標籤時底座高度不變（46px，字級 14px）', () => {
      expect((el.querySelector('.tabs') as HTMLElement).getBoundingClientRect().height).toBeCloseTo(46, 0);
    });
  });

  describe('灰底也過 WCAG（使用者 12-28 選焦點框 B、淺灰字 A）', () => {
    const tagged: TabItem[] = [
      { value: 'a', label: '選中', tags: [{ text: '草稿', color: 'LightWhite' }] },
      { value: 'b', label: '可以點', tags: [{ text: '草稿', color: 'LightWhite' }, { text: '已封存', color: 'White' }] },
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
        const whiteBg = parse(css(tabs()[1].querySelectorAll('.label')[1]).backgroundColor);
        expect(ratio(parse(tagText(1, 1)), whiteBg)).withContext('White 標籤字對自己的白底').toBeGreaterThanOrEqual(4.5);
      });
    }
  });
});
