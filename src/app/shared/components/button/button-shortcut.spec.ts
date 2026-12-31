import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ButtonColor, ButtonComponent, ButtonSize, ButtonVariant } from './button.component';
import { splitShortcut } from './button-shortcut';

/**
 * 主色實心按鈕改深藍、快速鍵提示改一鍵一框（2026-12-04）。
 * 這裡測得到的：拆鍵、報讀名稱、空字串與讀取中、平常狀態的顏色、各尺寸的排版。
 * 滑過、按下、鍵盤焦點、強制色彩在 Karma 進不去，放在 scripts/check-button-colors.mjs（範例網站上用 Playwright 量）。
 */

/** 讀瀏覽器算好的顏色：rgb()／rgba()／color(srgb r g b / a) → [r, g, b, a]，r g b 是 0～255 */
function rgba(css: string): [number, number, number, number] {
  const srgb = css.match(/^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/);
  if (srgb) return [+srgb[1] * 255, +srgb[2] * 255, +srgb[3] * 255, srgb[4] === undefined ? 1 : +srgb[4]].map((v, i) => (i < 3 ? Math.round(v) : v)) as [number, number, number, number];
  const m = css.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/);
  if (!m) throw new Error(`讀不懂的顏色：${css}`);
  return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
}

/** WCAG 相對亮度與對比（只看 r g b，背景要先確認是不透明的） */
function luminance([r, g, b]: number[]): number {
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(rgba(a)), luminance(rgba(b))].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** 報讀軟體念得到的文字：略過 aria-hidden 和 display:none 的子樹 */
function readableText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  if (!(node instanceof Element)) return '';
  if (node.getAttribute('aria-hidden') === 'true' || getComputedStyle(node).display === 'none') return '';
  return Array.from(node.childNodes).map(readableText).join('');
}

/** 元素和所有祖先的 opacity 乘起來（到 button 為止） */
function effectiveOpacity(el: Element, stop: Element): number {
  let o = 1;
  for (let e: Element | null = el; e && e !== stop.parentElement; e = e.parentElement) o *= +getComputedStyle(e).opacity;
  return o;
}

@Component({
  standalone: true,
  imports: [ButtonComponent],
  template: `
    <div [style.width]="boxWidth">
      <app-button class="ctl" [variant]="variant" [color]="color" [size]="size" [text]="text"
        [shortcut]="shortcut" [loading]="loading" [disabled]="disabled" [clickableWhenDisabled]="clickableWhenDisabled" [description]="description" [fullWidth]="fullWidth"></app-button>
    </div>
  `,
})
class ShortcutHostComponent {
  variant: ButtonVariant = 'filled';
  color: ButtonColor = 'primary';
  size: ButtonSize = 'M';
  text = '新增';
  shortcut = '⌘K';
  loading = false;
  disabled = false;
  clickableWhenDisabled = false;
  description = '';
  fullWidth = false;
  boxWidth: string | null = null;
}

describe('ButtonComponent — 快速鍵提示與主色（一鍵一框、深藍）', () => {
  let fixture: ComponentFixture<ShortcutHostComponent>;

  const btn = () => fixture.nativeElement.querySelector('.ctl button.btn') as HTMLButtonElement;
  const keys = () => Array.from(btn().querySelectorAll<HTMLElement>('.btn__key'));
  const hint = () => btn().querySelector<HTMLElement>('.btn__shortcut');
  const hintText = () => btn().querySelector<HTMLElement>('.btn__shortcut-text');

  function render(patch: Partial<ShortcutHostComponent> = {}): void {
    fixture?.destroy();
    fixture = TestBed.createComponent(ShortcutHostComponent);
    Object.assign(fixture.componentInstance, patch);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ShortcutHostComponent] }).compileComponents();
  });

  afterEach(() => fixture?.destroy());

  describe('拆鍵', () => {
    it('拆鍵規則 1：有「+」用「+」拆（Ctrl+Shift+P → Ctrl、Shift、P）', () => {
      expect(splitShortcut('Ctrl+Shift+P')).toEqual(['Ctrl', 'Shift', 'P']);
      expect(splitShortcut('Ctrl + S')).toEqual(['Ctrl', 'S']);
      render({ shortcut: 'Ctrl+Shift+P' });
      expect(keys().map((k) => k.textContent)).toEqual(['Ctrl', 'Shift', 'P']);
    });

    it('拆鍵規則 2：沒有「+」時 ⌘ ⇧ ⌥ ⌃ 各自一框，其餘合成一框（⌘⇧P → ⌘、⇧、P）', () => {
      expect(splitShortcut('⌘K')).toEqual(['⌘', 'K']);
      expect(splitShortcut('⌘⇧P')).toEqual(['⌘', '⇧', 'P']);
      expect(splitShortcut('⌥⌃Enter')).toEqual(['⌥', '⌃', 'Enter']);
      render({ shortcut: '⌘⇧P' });
      expect(keys().map((k) => k.textContent)).toEqual(['⌘', '⇧', 'P']);
    });

    it('拆鍵規則 3：其他字串整段一框；拆出空的一段（Ctrl++）也整段一框', () => {
      expect(splitShortcut('F5')).toEqual(['F5']);
      expect(splitShortcut('Ctrl++')).toEqual(['Ctrl++']);
      expect(splitShortcut('+')).toEqual(['+']);
      render({ shortcut: 'Esc' });
      expect(keys().map((k) => k.textContent)).toEqual(['Esc']);
    });
  });

  describe('報讀', () => {
    it('按鈕名稱跟改之前一樣：框是 aria-hidden，念的是原字串（「新增⌘K」）', () => {
      for (const shortcut of ['⌘K', '⌘⇧P', 'Ctrl+Shift+P']) {
        render({ shortcut });
        expect(btn().querySelector('.btn__keys')!.getAttribute('aria-hidden')).withContext(shortcut).toBe('true');
        expect(hintText()!.textContent).withContext(shortcut).toBe(shortcut);
        // 改之前：<span class="btn__text">新增</span><span class="btn__shortcut">⌘K</span>，念「新增⌘K」
        expect(readableText(btn())).withContext(shortcut).toBe(`新增${shortcut}`);
      }
    });

    it('XXS 也念原字串：框不顯示，原字串改成看得到', () => {
      render({ size: 'XXS', shortcut: 'Ctrl+Shift+P' });
      expect(readableText(btn())).toBe('新增Ctrl+Shift+P');
    });
  });

  describe('不顯示的情況', () => {
    for (const shortcut of ['', '   ']) {
      it(`shortcut=${JSON.stringify(shortcut)}：沒有提示、沒有框，按鈕寬度等於只有文字時`, () => {
        render({ shortcut: '' });
        const plain = btn().getBoundingClientRect().width;
        render({ shortcut });
        expect(hint()).toBeNull();
        expect(keys().length).toBe(0);
        expect(btn().getBoundingClientRect().width).toBe(plain);
      });
    }

    it('讀取中：提示看不見（收成 1px），快捷鍵字串照念，按鈕名稱不變', () => {
      render({ loading: true });
      const h = hint();
      expect(h).not.toBeNull();
      expect(h!.classList.contains('btn__sr')).toBeTrue();
      const r = h!.getBoundingClientRect();
      expect(r.width <= 1 && r.height <= 1).withContext('看不見').toBeTrue();
      expect(hintText()!.textContent!.trim()).toBe('⌘K');
    });
  });

  describe('filled primary 平常狀態', () => {
    it('對比 1：深藍底 #1a6489 配白字，對比 ≥ 4.5', () => {
      render();
      const s = getComputedStyle(btn());
      expect(s.backgroundColor).toBe('rgb(26, 100, 137)');
      expect(s.color).toBe('rgb(255, 255, 255)');
      expect(contrast(s.color, s.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    });

    it('對比 4（平常）：提示字色等於按鈕文字色、不再淡化，對比 ≥ 4.5；框線是文字色的 30%', () => {
      render();
      const bg = getComputedStyle(btn()).backgroundColor;
      const text = getComputedStyle(btn()).color;
      for (const k of keys()) {
        const s = getComputedStyle(k);
        expect(s.color).toBe(text);
        expect(effectiveOpacity(k, btn())).toBe(1);
        expect(contrast(s.color, bg)).toBeGreaterThanOrEqual(4.5);
        const [r, g, b, a] = rgba(s.borderTopColor);
        expect([r, g, b]).toEqual(rgba(text).slice(0, 3));
        expect(a).toBeCloseTo(0.3, 2);
        expect(s.borderTopWidth).toBe('1px');
        expect(s.borderTopStyle).toBe('solid');
      }
    });

    it('對比 5（雙行模式平常）：標題、說明都是按鈕的白字，各自對比 ≥ 4.5（滑過、按下在 check-button-colors 量）', () => {
      render({ description: '從試算表匯入，覆蓋目前的內容', fullWidth: true, boxWidth: '240px' });
      const s = getComputedStyle(btn());
      expect(s.backgroundColor).toBe('rgb(26, 100, 137)');
      for (const sel of ['.btn__text', '.btn__desc']) {
        const el = btn().querySelector<HTMLElement>(sel)!;
        expect(el).withContext(sel).not.toBeNull();
        const c = getComputedStyle(el).color;
        expect(c).withContext(sel).toBe('rgb(255, 255, 255)');
        expect(contrast(c, s.backgroundColor)).withContext(sel).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('雙行模式停用：照舊灰底，標題深色、說明灰色（這次不改停用）', () => {
      render({ description: '從試算表匯入，覆蓋目前的內容', fullWidth: true, boxWidth: '240px', disabled: true });
      expect(getComputedStyle(btn()).backgroundColor).toBe('rgb(231, 231, 231)');
      expect(getComputedStyle(btn().querySelector('.btn__text')!).color).toBe('rgb(28, 28, 46)');
      expect(getComputedStyle(btn().querySelector('.btn__desc')!).color).toBe('rgb(147, 147, 147)');
    });

    it('其他外觀的雙行模式平常狀態沒變：標題深色、說明灰色', () => {
      for (const [variant, color] of [['tonal', 'primary'], ['ghost', 'primary'], ['ghost', 'danger']] as Array<[ButtonVariant, ButtonColor]>) {
        render({ variant, color, description: '從試算表匯入，覆蓋目前的內容', fullWidth: true, boxWidth: '240px' });
        expect(getComputedStyle(btn().querySelector('.btn__text')!).color).withContext(`${variant} ${color} 標題`).toBe('rgb(28, 28, 46)');
        expect(getComputedStyle(btn().querySelector('.btn__desc')!).color).withContext(`${variant} ${color} 說明`).toBe('rgb(147, 147, 147)');
      }
    });

    it('雙行模式 filled success 平常也用按鈕的白字（2026-12-08 換成深綠 #538227，深色標題只剩 3.66:1）', () => {
      render({ variant: 'filled', color: 'success', description: '從試算表匯入，覆蓋目前的內容', fullWidth: true, boxWidth: '240px' });
      const s = getComputedStyle(btn());
      expect(s.backgroundColor).toBe('rgb(83, 130, 39)');
      for (const sel of ['.btn__text', '.btn__desc']) {
        const c = getComputedStyle(btn().querySelector(sel)!).color;
        expect(c).withContext(sel).toBe('rgb(255, 255, 255)');
        expect(contrast(c, s.backgroundColor)).withContext(sel).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('雙行模式 filled danger 平常也用按鈕的白字（2026-12-28 換成深紅 #c94848，深色標題只剩 3.59:1）', () => {
      render({ variant: 'filled', color: 'danger', description: '刪除後無法復原', fullWidth: true, boxWidth: '240px' });
      const s = getComputedStyle(btn());
      expect(s.backgroundColor).toBe('rgb(201, 72, 72)');
      for (const sel of ['.btn__text', '.btn__desc']) {
        const c = getComputedStyle(btn().querySelector(sel)!).color;
        expect(c).withContext(sel).toBe('rgb(255, 255, 255)');
        expect(contrast(c, s.backgroundColor)).withContext(sel).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('雙行模式 filled success 停用：照舊灰底，標題深色、說明灰色', () => {
      render({ variant: 'filled', color: 'success', description: '從試算表匯入，覆蓋目前的內容', fullWidth: true, boxWidth: '240px', disabled: true });
      expect(getComputedStyle(btn()).backgroundColor).toBe('rgb(231, 231, 231)');
      expect(getComputedStyle(btn().querySelector('.btn__text')!).color).toBe('rgb(28, 28, 46)');
      expect(getComputedStyle(btn().querySelector('.btn__desc')!).color).toBe('rgb(147, 147, 147)');
    });

    it('雙行模式 filled success 停用但可點（aria-disabled）：一樣是灰底，標題深色、說明灰色，不套白字', () => {
      render({ variant: 'filled', color: 'success', description: '從試算表匯入，覆蓋目前的內容', fullWidth: true, boxWidth: '240px', disabled: true, clickableWhenDisabled: true });
      expect(btn().getAttribute('aria-disabled')).toBe('true');
      expect(btn().disabled).toBeFalse();
      expect(getComputedStyle(btn()).backgroundColor).toBe('rgb(231, 231, 231)');
      expect(getComputedStyle(btn().querySelector('.btn__text')!).color).toBe('rgb(28, 28, 46)');
      expect(getComputedStyle(btn().querySelector('.btn__desc')!).color).toBe('rgb(147, 147, 147)');
    });
  });

  it('其他外觀平常狀態的底色、文字色（success、danger 是 2026-12-08 換過的紅綠，filled danger 2026-12-28 再換成 #c94848，filled neutral 2026-12-31 換成 #686868 白字，其餘跟改之前一樣）', () => {
    const before: Array<[ButtonVariant, ButtonColor, string, string]> = [
      ['filled', 'success', 'rgb(83, 130, 39)', 'rgb(255, 255, 255)'],
      ['filled', 'danger', 'rgb(201, 72, 72)', 'rgb(255, 255, 255)'],
      ['filled', 'neutral', 'rgb(104, 104, 104)', 'rgb(255, 255, 255)'],
      ['tonal', 'primary', 'rgb(241, 243, 245)', 'rgb(104, 104, 104)'],
      ['tonal', 'neutral', 'rgb(241, 243, 245)', 'rgb(104, 104, 104)'],
      ['tonal', 'danger', 'rgb(241, 243, 245)', 'rgb(165, 59, 59)'],
      ['outlined', 'primary', 'rgb(255, 255, 255)', 'rgb(104, 104, 104)'],
      ['outlined', 'success', 'rgb(255, 255, 255)', 'rgb(104, 104, 104)'],
      ['outlined', 'neutral', 'rgba(255, 255, 255, 0.7)', 'rgb(104, 104, 104)'],
      ['outlined', 'danger', 'rgb(255, 255, 255)', 'rgb(201, 72, 72)'],
      ['ghost', 'primary', 'rgba(0, 0, 0, 0)', 'rgb(104, 104, 104)'],
      ['ghost', 'neutral', 'rgba(0, 0, 0, 0)', 'rgb(104, 104, 104)'],
      ['ghost', 'danger', 'rgba(0, 0, 0, 0)', 'rgb(201, 72, 72)'],
      ['elevated', 'primary', 'rgba(0, 0, 0, 0)', 'rgb(104, 104, 104)'],
    ];
    for (const [variant, color, bg, text] of before) {
      render({ variant, color });
      const s = getComputedStyle(btn());
      expect([s.backgroundColor, s.color]).withContext(`${variant} ${color}`).toEqual([bg, text]);
      for (const k of keys()) expect(getComputedStyle(k).color).withContext(`${variant} ${color} 提示`).toBe(text);
    }
  });

  describe('尺寸 × 內容', () => {
    const SIZES: ButtonSize[] = ['XXS', 'XS', 'S', 'M', 'L'];
    const CONTENTS: Array<[string, number]> = [['⌘K', 2], ['⌘⇧P', 3], ['Ctrl+Shift+P', 3]];

    /** 框的上下都在按鈕內容區裡（扣掉上下內距），容差 0.5px */
    function expectInsideContentBox(label: string): void {
      const b = btn().getBoundingClientRect();
      const s = getComputedStyle(btn());
      const top = b.top + parseFloat(s.paddingTop) + parseFloat(s.borderTopWidth);
      const bottom = b.bottom - parseFloat(s.paddingBottom) - parseFloat(s.borderBottomWidth);
      for (const k of keys()) {
        const r = k.getBoundingClientRect();
        expect(r.top).withContext(`${label} 框頂 ${r.top} 內容區頂 ${top}`).toBeGreaterThanOrEqual(top - 0.5);
        expect(r.bottom).withContext(`${label} 框底 ${r.bottom} 內容區底 ${bottom}`).toBeLessThanOrEqual(bottom + 0.5);
      }
    }

    for (const size of SIZES.filter((s) => s !== 'XXS')) {
      for (const [shortcut, count] of CONTENTS) {
        it(`尺寸 ${size}、${shortcut}：${count} 框，框在內容區裡，和文字垂直置中差 ≤ 1px，框距 2px，提示沒被壓`, () => {
          render({ size, shortcut });
          expect(keys().length).toBe(count);
          expectInsideContentBox(`${size} ${shortcut}`);
          const text = btn().querySelector('.btn__text')!.getBoundingClientRect();
          const textMid = (text.top + text.bottom) / 2;
          const rects = keys().map((k) => k.getBoundingClientRect());
          for (const r of rects) expect(Math.abs((r.top + r.bottom) / 2 - textMid)).toBeLessThanOrEqual(1);
          for (let i = 1; i < rects.length; i++) expect(rects[i].left - rects[i - 1].right).toBeCloseTo(2, 1);
          expect(hint()!.scrollWidth).toBeLessThanOrEqual(hint()!.clientWidth);
          for (const k of keys()) expect(k.scrollWidth).toBeLessThanOrEqual(k.clientWidth);
        });
      }
    }

    it('尺寸 XXS：不畫框，直接顯示原字串，字在按鈕裡', () => {
      for (const [shortcut] of CONTENTS) {
        render({ size: 'XXS', shortcut });
        const t = hintText()!;
        expect(getComputedStyle(btn().querySelector('.btn__keys')!).display).withContext(shortcut).toBe('none');
        expect(t.getBoundingClientRect().width).withContext(shortcut).toBeGreaterThan(1);
        expect(t.scrollWidth).withContext(shortcut).toBeLessThanOrEqual(t.clientWidth);
        expect(getComputedStyle(t).color).withContext(shortcut).toBe('rgb(255, 255, 255)');
        const b = btn().getBoundingClientRect();
        const r = t.getBoundingClientRect();
        expect(r.top).withContext(shortcut).toBeGreaterThanOrEqual(b.top);
        expect(r.bottom).withContext(shortcut).toBeLessThanOrEqual(b.bottom);
      }
    });

    for (const size of SIZES) {
      it(`尺寸 ${size}、最長內容（160px 寬、長文字＋Ctrl+Shift+P）：文字變刪節號，提示完整`, () => {
        render({ size, shortcut: 'Ctrl+Shift+P', text: '把所有選取的項目移到封存區', fullWidth: true, boxWidth: '160px' });
        const textEl = btn().querySelector<HTMLElement>('.btn__text')!;
        expect(textEl.scrollWidth).toBeGreaterThan(textEl.clientWidth);
        expect(btn().getBoundingClientRect().width).toBe(160);
        const h = hint()!;
        expect(h.scrollWidth).toBeLessThanOrEqual(h.clientWidth);
        // 提示的寬度等於它自己要的寬度（沒被壓）：框寬總和＋框距＋左內距
        const want = size === 'XXS'
          ? hintText()!.scrollWidth + parseFloat(getComputedStyle(h).paddingLeft)
          : keys().reduce((sum, k) => sum + k.getBoundingClientRect().width, 0) + 2 * (keys().length - 1) + parseFloat(getComputedStyle(h).paddingLeft);
        expect(h.getBoundingClientRect().width).toBeCloseTo(want, 0);
        for (const k of keys()) expect(k.scrollWidth).toBeLessThanOrEqual(k.clientWidth);
        if (size !== 'XXS') expectInsideContentBox(`${size} 最長`);
      });
    }

    it('雙行模式（有說明）：提示排在說明下面一行，框高 16px 沒被壓扁', () => {
      render({ variant: 'ghost', description: '從試算表匯入，覆蓋目前的內容', shortcut: '⌘⇧I', fullWidth: true, boxWidth: '240px' });
      const desc = btn().querySelector('.btn__desc')!.getBoundingClientRect();
      for (const k of keys()) {
        const r = k.getBoundingClientRect();
        expect(r.top).toBeGreaterThanOrEqual(desc.bottom);
        expect(r.height).toBe(16);
      }
    });
  });
});
