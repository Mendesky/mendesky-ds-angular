import { Component } from '@angular/core';
import { ActionMenuComponent } from '../action-menu/action-menu.component';
import { MenuItemComponent } from '../menu-item/menu-item.component';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { IconBtnComponent } from './icon-btn.component';
import { IconComponent } from '../icon/icon.component';

/**
 * 把焦點移到 to（null＝移走）。CI 視窗沒焦點時瀏覽器不發焦點事件，這時照瀏覽器的順序手動補發
 * （blur、focusout 帶要拿到焦點的元素；focus、focusin 帶剛失去焦點的元素），測試才不會因此失準
 */
function moveFocus(to: HTMLElement | null): void {
  const from = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  const real = document.hasFocus();
  if (to) to.focus();
  else from?.blur();
  if (real) return;
  if (from) {
    from.dispatchEvent(new FocusEvent('blur', { relatedTarget: to }));
    from.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: to }));
  }
  if (to && document.activeElement === to) {
    to.dispatchEvent(new FocusEvent('focus', { relatedTarget: from }));
    to.dispatchEvent(new FocusEvent('focusin', { bubbles: true, relatedTarget: from }));
  }
}

/**
 * app-icon-btn 當選單觸發鈕（例：More）：ariaHaspopup／ariaExpanded 要落在內層 button.icon-btn。
 * 動作選單關閉後在 Safari 找回觸發鈕，找的是標了 aria-haspopup 的那顆可以拿焦點的按鈕；
 * 標在外框（app-icon-btn 或包 tooltip 的 div）上，找到了也 focus 不了。
 */
@Component({
  standalone: true,
  imports: [IconBtnComponent],
  template: `
    <app-icon-btn class="trigger" ariaLabel="更多操作" ariaHaspopup="menu" [ariaExpanded]="expanded"></app-icon-btn>
    <app-icon-btn class="plain" ariaLabel="編輯"></app-icon-btn>
  `,
})
class HostComponent {
  expanded = true;
}

describe('IconBtnComponent — ariaHaspopup／ariaExpanded（打開選單的圖示按鈕）', () => {
  let fixture: ComponentFixture<HostComponent>;
  const inner = (cls: string) => fixture.nativeElement.querySelector(`app-icon-btn.${cls} button.icon-btn`) as HTMLButtonElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('設 ariaHaspopup="menu"、ariaExpanded=true → 內層 button 有 aria-haspopup="menu"、aria-expanded="true"；改成 false 時輸出 "false"', () => {
    expect(inner('trigger').getAttribute('aria-haspopup')).toBe('menu');
    expect(inner('trigger').getAttribute('aria-expanded')).toBe('true');
    fixture.componentInstance.expanded = false;
    fixture.detectChanges();
    expect(inner('trigger').getAttribute('aria-expanded')).toBe('false');
  });

  it('外框（app-icon-btn、包 tooltip 的 div）不帶 aria-haspopup／aria-expanded', () => {
    const host = fixture.nativeElement.querySelector('app-icon-btn.trigger') as HTMLElement;
    const wrap = host.querySelector('.icon-btn-wrap') as HTMLElement;
    for (const el of [host, wrap]) {
      expect(el.hasAttribute('aria-haspopup')).toBeFalse();
      expect(el.hasAttribute('aria-expanded')).toBeFalse();
    }
  });

  it('不設時內層 button 不輸出這兩個屬性', () => {
    expect(inner('plain').hasAttribute('aria-haspopup')).toBeFalse();
    expect(inner('plain').hasAttribute('aria-expanded')).toBeFalse();
  });
});

/**
 * 實心主色（PrimaryFilled）＋ size="12"：頁面主要的新增入口。外觀要跟全域 .app-action-cta-btn 一樣：
 * 24×24、主色底、白色圖示、圓角 4px、停用 40% 不透明。斷言查計算後樣式，不只查 class。
 */
@Component({
  standalone: true,
  imports: [IconBtnComponent],
  template: `
    <app-icon-btn size="12" propClass="PrimaryFilled" ariaLabel="新增項目" [disabled]="disabled">
      <span class="glyph"></span>
    </app-icon-btn>
  `,
})
class PrimaryFilledHostComponent {
  disabled = false;
}

describe('IconBtnComponent — PrimaryFilled 與 size="12"', () => {
  let fixture: ComponentFixture<PrimaryFilledHostComponent>;
  const btn = () => fixture.nativeElement.querySelector('button.icon-btn') as HTMLButtonElement;
  const iconWrap = () => fixture.nativeElement.querySelector('.icon-btn__icon-wrap') as HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(PrimaryFilledHostComponent);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('按鈕 24×24、圖示區 12×12', () => {
    const r = btn().getBoundingClientRect();
    expect([r.width, r.height]).toEqual([24, 24]);
    const w = iconWrap().getBoundingClientRect();
    expect([w.width, w.height]).toEqual([12, 12]);
  });

  it('深藍底 #1a6489（跟 app-button filled primary 同色）、白色圖示、圓角 4px、平常不淡化', () => {
    const cs = getComputedStyle(btn());
    expect(cs.backgroundColor).toBe('rgb(26, 100, 137)');
    expect(cs.color).toBe('rgb(255, 255, 255)');
    expect(cs.borderTopLeftRadius).toBe('4px');
    expect(cs.opacity).toBe('1');
  });

  it('停用時 40% 不透明，跟全域新增鈕一樣（其他外觀是 50%）', () => {
    fixture.componentInstance.disabled = true;
    fixture.detectChanges();
    expect(btn().disabled).toBeTrue();
    expect(getComputedStyle(btn()).opacity).toBe('0.4');
  });

  it('ariaLabel 落在內層按鈕', () => {
    expect(btn().getAttribute('aria-label')).toBe('新增項目');
  });
});

/**
 * 全域 .app-action-cta-btn（本體 core.scss）：沒有元件可用的地方（例如空狀態裡的 [+]）用它，
 * 外觀要跟 PrimaryFilled 一樣。Karma 量平常、停用；滑過、按下在 scripts/check-button-colors.mjs 用真的滑鼠量。
 */
@Component({
  standalone: true,
  imports: [IconBtnComponent, IconComponent],
  template: `
    <app-icon-btn size="12" propClass="PrimaryFilled" ariaLabel="新增" [disabled]="disabled">
      <app-icon name="Plus" size="12"></app-icon>
    </app-icon-btn>
    <button type="button" class="app-action-cta-btn" aria-label="新增" [disabled]="disabled">
      <app-icon name="Plus" size="12" style="color:#fff"></app-icon>
    </button>
  `,
})
class CtaPairHostComponent {
  disabled = false;
}

describe('全域 .app-action-cta-btn 跟 PrimaryFilled 同一個外觀', () => {
  let fixture: ComponentFixture<CtaPairHostComponent>;
  const filled = () => fixture.nativeElement.querySelector('button.icon-btn') as HTMLButtonElement;
  const cta = () => fixture.nativeElement.querySelector('button.app-action-cta-btn') as HTMLButtonElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(CtaPairHostComponent);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('平常：深藍底 #1a6489、24px 高、圓角 4px、不淡化，兩種一樣', () => {
    for (const [name, el] of [['PrimaryFilled', filled()], ['.app-action-cta-btn', cta()]] as const) {
      const cs = getComputedStyle(el);
      expect(cs.backgroundColor).withContext(name).toBe('rgb(26, 100, 137)');
      expect(cs.height).withContext(name).toBe('24px');
      expect(cs.borderTopLeftRadius).withContext(name).toBe('4px');
      expect(cs.opacity).withContext(name).toBe('1');
    }
  });

  it('停用：兩種都淡到 40%', () => {
    fixture.componentInstance.disabled = true;
    fixture.detectChanges();
    expect(getComputedStyle(filled()).opacity).toBe('0.4');
    expect(getComputedStyle(cta()).opacity).toBe('0.4');
  });
});

/**
 * DS-12：loading。轉圈取代圖示；不加原生 disabled（焦點才留得住）、改用 aria-busy＋aria-disabled；
 * 點了不送出；不淡化（停用的 50% 會讓轉圈對比掉到 3:1 以下）；滑過不變色。
 */
@Component({
  standalone: true,
  imports: [IconBtnComponent],
  template: `
    <app-icon-btn class="lb" [size]="size" [propClass]="propClass" [loading]="loading" [loadingSize]="loadingSize"
      [loadingLabel]="loadingLabel" [disabled]="disabled" ariaLabel="列印"
      (btnClick)="clicks = clicks + 1" (click)="hostClicks = hostClicks + 1">
      <span class="proj">P</span>
    </app-icon-btn>
  `,
})
class LoadingHostComponent {
  size: '12' | '16-' | '16' | '24' | '32' | '36' | '48' = '24';
  propClass: 'Normal' | 'Modal' | 'PrimaryFilled' = 'Normal';
  loading = false;
  loadingSize: '12' | '16' | '24' | '36' | null = null;
  loadingLabel = '';
  disabled = false;
  clicks = 0;
  /** 外層自己綁的 (click)：載入中不該收到 */
  hostClicks = 0;
}

describe('IconBtnComponent — loading（DS-12）', () => {
  let fixture: ComponentFixture<LoadingHostComponent>;
  const host = () => fixture.componentInstance;
  const button = () => fixture.nativeElement.querySelector('button.icon-btn') as HTMLButtonElement;
  const spinner = () => fixture.nativeElement.querySelector('app-spinner') as HTMLElement | null;
  const proj = () => fixture.nativeElement.querySelector('.proj') as HTMLElement;
  const set = (patch: Partial<LoadingHostComponent>) => { Object.assign(host(), patch); fixture.detectChanges(); };

  beforeEach(() => {
    fixture = TestBed.createComponent(LoadingHostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => { fixture.nativeElement.remove(); fixture.destroy(); });

  it('沒有 loading：顯示投影的圖示，沒有轉圈、沒有 aria-busy', () => {
    expect(proj().getClientRects().length).toBeGreaterThan(0);
    expect(spinner()).toBeNull();
    expect(button().hasAttribute('aria-busy')).toBeFalse();
    expect(button().hasAttribute('aria-disabled')).toBeFalse();
  });

  it('loading：轉圈取代圖示，轉圈是裝飾用', () => {
    set({ loading: true });
    expect(proj().getClientRects().length).toBe(0);
    expect(spinner()).not.toBeNull();
    expect(spinner()!.getAttribute('aria-hidden')).toBe('true');
  });

  it('loading：aria-busy＝true、aria-disabled＝true，沒有原生 disabled', () => {
    set({ loading: true });
    expect(button().getAttribute('aria-busy')).toBe('true');
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(button().disabled).toBeFalse();
  });

  it('loading 又 disabled：以 disabled 為準（原生 disabled，不另外輸出 aria-disabled）', () => {
    set({ loading: true, disabled: true });
    expect(button().disabled).toBeTrue();
    expect(button().hasAttribute('aria-disabled')).toBeFalse();
  });

  it('loading：點了不送出 btnClick；結束後恢復', () => {
    set({ loading: true });
    button().click();
    expect(host().clicks).toBe(0);
    set({ loading: false });
    button().click();
    expect(host().clicks).toBe(1);
  });

  it('載入前有焦點，載入中焦點還在按鈕上', () => {
    button().focus();
    expect(document.activeElement).toBe(button());
    set({ loading: true });
    expect(document.activeElement).toBe(button());
  });

  // ── 載入中的按鍵（跟 app-button 同一套）：Enter、Space 不送出、不往外層傳；按住跨過載入結束也不再送 ──
  const key = (type: 'keydown' | 'keyup', k: string, repeat = false) => {
    const e = new KeyboardEvent(type, { key: k, repeat, bubbles: true, cancelable: true });
    button().dispatchEvent(e);
    return e;
  };

  it('載入中按 Enter、Space：擋下（不觸發點擊），也不往外層傳；其他鍵照常', () => {
    set({ loading: true });
    let outer = 0;
    const onOuter = () => outer++;
    (fixture.nativeElement as HTMLElement).addEventListener('keydown', onOuter);
    for (const k of ['Enter', ' ']) {
      expect(key('keydown', k).defaultPrevented).withContext(`${k} 擋下`).toBeTrue();
      key('keyup', k);
    }
    expect(outer).withContext('外層收不到').toBe(0);
    expect(key('keydown', 'Tab').defaultPrevented).withContext('其他鍵照常').toBeFalse();
    expect(outer).toBe(1);
    (fixture.nativeElement as HTMLElement).removeEventListener('keydown', onOuter);
  });

  it('載入中按下、載入結束時還按著：Enter 連發、Space 放開都擋下；放開後恢復', () => {
    set({ loading: true });
    key('keydown', 'Enter');
    key('keydown', ' ');
    set({ loading: false });
    expect(key('keydown', 'Enter', true).defaultPrevented).withContext('Enter 連發').toBeTrue();
    expect(key('keyup', 'Enter').defaultPrevented).withContext('Enter 放開').toBeTrue();
    expect(key('keydown', ' ', true).defaultPrevented).withContext('Space 連發').toBeTrue();
    expect(key('keyup', ' ').defaultPrevented).withContext('Space 放開不觸發點擊').toBeTrue();
    expect(key('keydown', 'Enter').defaultPrevented).withContext('放開後再按 Enter 照常').toBeFalse();
    expect(key('keydown', ' ').defaultPrevented).withContext('放開後再按 Space 照常').toBeFalse();
    expect(key('keyup', ' ').defaultPrevented).toBeFalse();
  });

  it('載入中按住 Space、焦點離開後在別處放開：回來第一次按 Space 照常', () => {
    set({ loading: true });
    key('keydown', ' ');
    // 按著時 Tab 走開：keyup 落在別的元素上，這顆收不到。CI 視窗沒焦點時 focus() 不發 blur，這裡直接送 blur 事件
    button().dispatchEvent(new FocusEvent('blur'));
    set({ loading: false });
    expect(key('keydown', ' ').defaultPrevented).withContext('回來按 Space').toBeFalse();
    expect(key('keyup', ' ').defaultPrevented).withContext('放開照常觸發點擊').toBeFalse();
  });

  it('不是載入中：Enter、Space 與連發照常（只擋載入中按下的那一次）', () => {
    expect(key('keydown', 'Enter').defaultPrevented).toBeFalse();
    expect(key('keydown', 'Enter', true).defaultPrevented).toBeFalse();
    key('keyup', 'Enter');
    expect(key('keydown', ' ').defaultPrevented).toBeFalse();
    expect(key('keyup', ' ').defaultPrevented).toBeFalse();
  });

  it('loading 又 disabled：以 disabled 為準，不攔按鍵（原生停用本來就收不到）', () => {
    set({ loading: true, disabled: true });
    let outer = 0;
    const onOuter = () => outer++;
    (fixture.nativeElement as HTMLElement).addEventListener('keydown', onOuter);
    expect(key('keydown', 'Enter').defaultPrevented).toBeFalse();
    expect(outer).toBe(1);
    key('keyup', 'Enter');
    (fixture.nativeElement as HTMLElement).removeEventListener('keydown', onOuter);
    set({ disabled: false, loading: false });
    expect(key('keydown', 'Enter', true).defaultPrevented).withContext('停用時按下的不算載入中那一次').toBeFalse();
  });

  it('內層 button 是 type="button"：放在表單裡按 Enter、Space 不會送出表單', () => {
    expect(button().type).toBe('button');
  });

  it('loading：不淡化；滑鼠事件不落在按鈕上（滑過不變色）', () => {
    set({ loading: true });
    expect(getComputedStyle(button()).opacity).toBe('1');
    expect(getComputedStyle(button()).pointerEvents).toBe('none');
  });

  it('PrimaryFilled loading 也不淡化', () => {
    set({ propClass: 'PrimaryFilled', size: '12', loading: true });
    expect(getComputedStyle(button()).opacity).toBe('1');
  });

  it('Modal loading：轉圈是白色（Modal 放在深色底上）', () => {
    set({ propClass: 'Modal', loading: true });
    expect(getComputedStyle(spinner()!).color).toBe('rgb(255, 255, 255)');
  });

  const sizes: Array<[LoadingHostComponent['size'], string]> = [
    ['12', '12'], ['16-', '16'], ['16', '16'], ['24', '24'], ['32', '24'], ['36', '36'], ['48', '36'],
  ];
  for (const [size, px] of sizes) {
    it(`size=${size} 的轉圈預設 ${px}px`, () => {
      set({ size, loading: true });
      expect(spinner()!.querySelector('svg')!.getAttribute('width')).toBe(px);
    });
  }

  it('loadingSize 指定轉圈大小（圖示比按鈕的圖示位置小時用）', () => {
    set({ size: '24', loadingSize: '16', loading: true });
    expect(spinner()!.querySelector('svg')!.getAttribute('width')).toBe('16');
  });

  // ── 第一輪審查：click 不外傳 ──
  // 載入中按鈕 pointer-events: none，滑鼠實際點到的是外框 div；鍵盤 Enter／空白鍵在按鈕上也會發出原生 click。兩條都要擋。
  it('loading：點按鈕（含鍵盤觸發的 click），外層綁的 (click) 收不到', () => {
    set({ loading: true });
    button().click();
    expect(host().hostClicks).toBe(0);
  });

  it('loading：點外框（滑鼠實際點到的地方），外層綁的 (click) 收不到', () => {
    set({ loading: true });
    (fixture.nativeElement.querySelector('.icon-btn-wrap') as HTMLElement).click();
    expect(host().hostClicks).toBe(0);
  });

  it('沒有 loading：外層綁的 (click) 照常收到', () => {
    button().click();
    expect(host().hostClicks).toBe(1);
  });

  // ── 第一輪審查：loadingLabel（報讀軟體念出在等什麼） ──
  const statusEl = () => fixture.nativeElement.querySelector('app-icon-btn [role="status"]') as HTMLElement | null;

  it('沒設 loadingLabel：沒有 role="status"', () => {
    set({ loading: true });
    expect(statusEl()).toBeNull();
  });

  it('設了 loadingLabel、還沒載入：已經有一個空的 role="status"，在按鈕外面', () => {
    set({ loadingLabel: '產生 PDF 中…' });
    expect(statusEl()).not.toBeNull();
    expect(statusEl()!.textContent?.trim()).toBe('');
    expect(button().contains(statusEl())).toBeFalse();
  });

  it('載入中：同一個 status 填入 loadingLabel；結束後清空', () => {
    set({ loadingLabel: '產生 PDF 中…' });
    const before = statusEl();
    set({ loading: true });
    expect(statusEl()).toBe(before);
    expect(statusEl()!.textContent?.trim()).toBe('產生 PDF 中…');
    set({ loading: false });
    expect(statusEl()!.textContent?.trim()).toBe('');
  });

  it('status 視覺上隱藏（不佔版面）', () => {
    set({ loadingLabel: '產生 PDF 中…', loading: true });
    const rect = statusEl()!.getBoundingClientRect();
    expect(rect.width).toBeLessThanOrEqual(1);
    expect(rect.height).toBeLessThanOrEqual(1);
  });
});

/**
 * 本體規格 icon-btn.ts 的「部位」「狀態」「無障礙」「可以這樣做」「不要這樣做」寫明的畫面與報讀。
 */
@Component({
  standalone: true,
  imports: [IconBtnComponent, IconComponent],
  template: `
    <div class="ib-spec-host" style="padding: 60px">
      <app-icon-btn [size]="size" [propClass]="propClass" [active]="active" [toggle]="toggle" [disabled]="disabled"
        [tooltip]="tooltip" [shortcutHint]="shortcutHint" [ariaLabel]="ariaLabel"
        (btnClick)="clicks = clicks + 1">
        <app-icon name="Close" [size]="iconSize"></app-icon>
      </app-icon-btn>
    </div>
  `,
})
class SpecHostComponent {
  size: '12' | '16-' | '16' | '24' | '32' | '36' | '48' = '24';
  iconSize: '12' | '16' | '24' | '32' | '36' | '48' = '24';
  propClass: 'Normal' | 'Warning' | 'CardBtn' | 'CardBtnPdSmall' | 'Block' | 'Block-Transparent' | 'PrimaryFilled' = 'Normal';
  active = false;
  toggle = false;
  disabled = false;
  tooltip = '';
  shortcutHint = '';
  ariaLabel = '';
  clicks = 0;
}

describe('IconBtnComponent — 規格寫明的部位、狀態與報讀', () => {
  let fixture: ComponentFixture<SpecHostComponent>;

  /** 每次都重新建一個，傳進來的設定在第一次畫之前就生效 */
  function render(patch: Partial<SpecHostComponent> = {}) {
    fixture?.nativeElement.remove();
    fixture?.destroy();
    fixture = TestBed.createComponent(SpecHostComponent);
    Object.assign(fixture.componentInstance, patch);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      wrap: el.querySelector('.icon-btn-wrap') as HTMLElement,
      button: el.querySelector('button.icon-btn') as HTMLButtonElement,
    };
  }

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const portals = () => Array.from(document.body.querySelectorAll('app-tooltip-portal')) as HTMLElement[];
  const box = (el: Element) => {
    const r = el.getBoundingClientRect();
    return [r.width, r.height];
  };

  afterEach(() => {
    fixture?.nativeElement.remove();
    fixture?.destroy();
    portals().forEach((p) => p.remove());
  });

  it('外框：大小跟著 size（12→24、16-→20、16→32、24→44、32→60、36→68、48→88），CardBtn 的 16 是 28；圓形', () => {
    const cases: [SpecHostComponent['size'], number][] = [['12', 24], ['16-', 20], ['16', 32], ['24', 44], ['32', 60], ['36', 68], ['48', 88]];
    for (const [size, px] of cases) {
      const { button } = render({ size });
      expect(box(button)).withContext(`size ${size}`).toEqual([px, px]);
      expect(getComputedStyle(button).borderTopLeftRadius).withContext(`size ${size}`).toBe('99px');
    }
    expect(box(render({ size: '16', iconSize: '16', propClass: 'CardBtn' }).button)).toEqual([28, 28]);
  });

  it('外框：Block、Block-Transparent、PrimaryFilled 是 4px 圓角；Block 兩種貼著圖示，不固定大小', () => {
    for (const propClass of ['Block', 'Block-Transparent', 'PrimaryFilled'] as const) {
      expect(getComputedStyle(render({ propClass }).button).borderTopLeftRadius).withContext(propClass).toBe('4px');
    }
    for (const propClass of ['Block', 'Block-Transparent'] as const) {
      const [w, h] = box(render({ propClass, size: '24', iconSize: '24' }).button);
      expect(w).withContext(propClass).toBe(24 + 12);
      expect(h).withContext(propClass).toBe(24 + 2);
    }
  });

  it('圖示：圖示區是 size 的 px 見方', () => {
    for (const [size, px] of [['12', 12], ['16', 16], ['24', 24], ['48', 48]] as const) {
      const wrapEl = render({ size }).button.querySelector('.icon-btn__icon-wrap')!;
      expect(box(wrapEl)).withContext(`size ${size}`).toEqual([px, px]);
    }
  });

  it('圖示：畫出來的顏色等於按鈕的文字色（Normal、Warning、PrimaryFilled）', () => {
    for (const propClass of ['Normal', 'Warning', 'PrimaryFilled'] as const) {
      const { button } = render({ propClass });
      const shapes = Array.from(button.querySelectorAll('app-icon svg *')) as SVGElement[];
      const painted = shapes.flatMap((el) => {
        const s = getComputedStyle(el);
        return [s.stroke, s.fill].filter((c) => c && c !== 'none');
      });
      expect(painted.length).withContext(propClass).toBeGreaterThan(0);
      expect(new Set(painted)).withContext(propClass).toEqual(new Set([getComputedStyle(button).color]));
    }
  });

  it('提示：滑鼠停 0.3 秒後才出現，在按鈕上方；shortcutHint 接在括號裡', async () => {
    const { wrap, button } = render({ tooltip: '新增', shortcutHint: '⌘N', ariaLabel: '新增' });
    wrap.dispatchEvent(new MouseEvent('mouseenter'));
    await wait(200);
    expect(portals().length).withContext('0.2 秒時還沒出現').toBe(0);
    await wait(200);
    expect(portals().length).toBe(1);
    expect(portals()[0].textContent!.trim()).toBe('新增（⌘N）');
    await wait(50);
    const tip = portals()[0].firstElementChild!.getBoundingClientRect();
    expect(tip.bottom).toBeLessThanOrEqual(button.getBoundingClientRect().top);
  });

  it('提示：只設 shortcutHint 也會出現，只顯示它；兩個都沒設就沒有提示', async () => {
    const only = render({ shortcutHint: '⌘N', ariaLabel: '新增' });
    only.wrap.dispatchEvent(new MouseEvent('mouseenter'));
    await wait(400);
    expect(portals().length).toBe(1);
    expect(portals()[0].textContent!.trim()).toBe('⌘N');
    portals().forEach((p) => p.remove());
    const none = render({ ariaLabel: '新增' });
    none.wrap.dispatchEvent(new MouseEvent('mouseenter'));
    await wait(400);
    expect(portals().length).toBe(0);
  });

  it('啟用：Normal、CardBtnPdSmall 變綠底 #538227 白圖示（2026-12-10 深一階）；其他外觀設了也不變色', () => {
    for (const propClass of ['Normal', 'CardBtnPdSmall'] as const) {
      const s = getComputedStyle(render({ propClass, active: true }).button);
      expect(s.backgroundColor).withContext(propClass).toBe('rgb(83, 130, 39)');
      expect(s.color).withContext(propClass).toBe('rgb(255, 255, 255)');
    }
    for (const propClass of ['Warning', 'CardBtn', 'Block'] as const) {
      const off = getComputedStyle(render({ propClass }).button);
      const [bg, color] = [off.backgroundColor, off.color];
      const on = getComputedStyle(render({ propClass, active: true }).button);
      expect([on.backgroundColor, on.color]).withContext(propClass).toEqual([bg, color]);
    }
  });

  it('停用：淡成一半、禁止游標，點了不送出', () => {
    const { button } = render({ disabled: true });
    const s = getComputedStyle(button);
    expect(s.opacity).toBe('0.5');
    expect(s.cursor).toBe('not-allowed');
    button.click();
    expect(fixture.componentInstance.clicks).toBe(0);
  });

  it('用鍵盤移到按鈕上，提示 0.3 秒後出現（2026-12-28 起）；滑鼠點了拿到焦點不出現，滑鼠停在上面才會', async () => {
    const { wrap, button } = render({ tooltip: '新增', ariaLabel: '新增' });
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    moveFocus(button);
    expect(document.activeElement).toBe(button);
    await wait(400);
    expect(portals().length).withContext('鍵盤').toBe(1);
    moveFocus(null);
    await wait(50);
    expect(portals().length).withContext('離開').toBe(0);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
    moveFocus(button);
    await wait(400);
    expect(portals().length).withContext('滑鼠點').toBe(0);
    wrap.dispatchEvent(new MouseEvent('mouseenter'));
    await wait(400);
    expect(portals().length).toBe(1);
  });

  it('只設 tooltip、沒設 ariaLabel：按鈕沒有名稱（沒有 aria-label，提示不在按鈕裡、也沒連到按鈕，圖示不念）', async () => {
    const { wrap, button } = render({ tooltip: '新增' });
    wrap.dispatchEvent(new MouseEvent('mouseenter'));
    await wait(400);
    expect(portals().length).toBe(1);
    expect(button.contains(portals()[0])).toBeFalse();
    for (const attr of ['aria-label', 'aria-labelledby', 'aria-describedby', 'title']) {
      expect(button.hasAttribute(attr)).withContext(attr).toBeFalse();
    }
    const readable = Array.from(button.querySelectorAll('*')).filter((el) => !el.closest('[aria-hidden="true"]'));
    const text = readable.flatMap((el) => Array.from(el.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent!.trim()));
    expect(text.join('')).toBe('');
    expect(button.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('toggle：aria-pressed 跟著 active；只設 active 不輸出 aria-pressed', () => {
    expect(render({ active: true }).button.hasAttribute('aria-pressed')).toBeFalse();
    expect(render({ toggle: true, active: true }).button.getAttribute('aria-pressed')).toBe('true');
    expect(render({ toggle: true, active: false }).button.getAttribute('aria-pressed')).toBe('false');
  });
});

/**
 * 選取中（active）的顏色：2026-12-10 使用者選「深一階」。原本 #8fd053 配白色圖示只有 1.86:1，圖示要 3:1（WCAG 1.4.11）。
 * 選取中是 class，Karma 量得到平常的樣子；滑過、按下在 scripts/check-icon-btn-colors.mjs 用真的滑鼠量。
 */
@Component({
  standalone: true,
  imports: [IconBtnComponent, IconComponent],
  template: `
    <app-icon-btn class="n" propClass="Normal" size="16" ariaLabel="篩選" [active]="true"><app-icon name="Filter" size="16"></app-icon></app-icon-btn>
    <app-icon-btn class="pd" propClass="CardBtnPdSmall" size="16" ariaLabel="篩選" [active]="true"><app-icon name="Filter" size="16"></app-icon></app-icon-btn>
    <app-icon-btn class="off" propClass="Normal" size="16" ariaLabel="篩選"><app-icon name="Filter" size="16"></app-icon></app-icon-btn>
  `,
})
class SelectedHostComponent {}

describe('IconBtnComponent — 選取中的顏色', () => {
  let fixture: ComponentFixture<SelectedHostComponent>;
  const btn = (cls: string) => fixture.nativeElement.querySelector(`app-icon-btn.${cls} button.icon-btn`) as HTMLButtonElement;
  const lum = (rgb: string) => {
    const [r, g, b] = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => {
      const c = +v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(SelectedHostComponent);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('Normal、CardBtnPdSmall 選取中：綠底 #538227、白色圖示，圖示對比至少 3:1', () => {
    for (const cls of ['n', 'pd']) {
      const el = btn(cls);
      const bg = getComputedStyle(el).backgroundColor;
      const icon = getComputedStyle(el.querySelector('app-icon svg') ?? el).color;
      expect(bg).withContext(cls).toBe('rgb(83, 130, 39)');
      expect(icon).withContext(cls).toBe('rgb(255, 255, 255)');
      expect(ratio(bg, icon)).withContext(cls).toBeGreaterThanOrEqual(3);
    }
  });

  it('沒選取的 Normal：白底灰色圖示（平常的樣子不變）', () => {
    const el = btn('off');
    expect(getComputedStyle(el).backgroundColor).toBe('rgb(255, 255, 255)');
    expect(getComputedStyle(el.querySelector('app-icon svg') ?? el).color).toBe('rgb(104, 104, 104)');
  });
});

/**
 * 用鍵盤移到圖示按鈕時顯示提示（2026-12-28）。
 * 提示掛在外框（停用的按鈕收不到滑鼠事件，停用時的提示靠外框才顯示得出來），焦點落在裡面的按鈕；
 * focus、blur 不會冒泡，原本外框收不到，Tab 移過去等多久都不出現。
 * 跟 #button 的停用原因、#select 的完整名稱一樣：只有最後一次操作是鍵盤才因為焦點顯示（滑鼠點了、程式移焦點都不跳），
 * 看得到時第一次 Esc 只關提示（外層的對話框不跟著關）
 */
@Component({
  standalone: true,
  imports: [IconBtnComponent],
  template: `
    <button class="before" type="button">前</button>
    <app-icon-btn tooltip="新增" ariaLabel="新增" [disabled]="disabled" [loading]="loading" (btnClick)="clicks = clicks + 1"></app-icon-btn>
    <button class="after" type="button">後</button>
  `,
})
class FocusTipHostComponent {
  disabled = false;
  loading = false;
  clicks = 0;
}

describe('IconBtnComponent — 用鍵盤移到時顯示提示', () => {
  let fixture: ComponentFixture<FocusTipHostComponent>;
  const q = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement;
  const wrap = () => q('.icon-btn-wrap');
  const button = () => q('button.icon-btn') as HTMLButtonElement;
  const portals = () => Array.from(document.body.querySelectorAll('app-tooltip-portal')) as HTMLElement[];
  const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  const keyboard = (key = 'Tab') => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

  function render(patch: Partial<FocusTipHostComponent> = {}): void {
    fixture = TestBed.createComponent(FocusTipHostComponent);
    Object.assign(fixture.componentInstance, patch);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  }

  afterEach(() => {
    moveFocus(null);
    fixture?.destroy();
    fixture?.nativeElement.remove();
    portals().forEach((p) => p.remove());
  });

  it('用鍵盤移到裡面的按鈕：0.3 秒後顯示提示；移走就關', fakeAsync(() => {
    render();
    keyboard();
    moveFocus(button());
    tick(299);
    expect(portals().length).withContext('0.3 秒前').toBe(0);
    tick(1);
    expect(portals().length).toBe(1);
    expect(portals()[0].textContent!.trim()).toBe('新增');
    keyboard();
    moveFocus(q('.after'));
    tick();
    expect(portals().length).withContext('移走').toBe(0);
  }));

  it('用滑鼠點按鈕（最後一次操作是滑鼠）：拿到焦點不顯示', fakeAsync(() => {
    render();
    pointer();
    moveFocus(button());
    tick(300);
    expect(portals().length).toBe(0);
  }));

  it('滑過顯示後用滑鼠點、再移開：提示關掉（焦點還在按鈕上也不黏著）', fakeAsync(() => {
    render();
    wrap().dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(portals().length).toBe(1);
    pointer();
    moveFocus(button());
    wrap().dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(portals().length).toBe(0);
  }));

  it('用鍵盤移到時出現的：滑鼠經過再移開不關，焦點離開才關', fakeAsync(() => {
    render();
    keyboard();
    moveFocus(button());
    tick(300);
    wrap().dispatchEvent(new MouseEvent('mouseenter'));
    wrap().dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(portals().length).toBe(1);
  }));

  it('選單關掉、程式把焦點放回按鈕：用 Esc、Enter 關的（鍵盤）顯示；用滑鼠點選項關的不顯示', fakeAsync(() => {
    render();
    moveFocus(q('.after'));
    keyboard('Escape');
    moveFocus(button());
    tick(300);
    expect(portals().length).withContext('鍵盤關掉選單').toBe(1);
    moveFocus(q('.after'));
    tick();
    pointer();
    moveFocus(button());
    tick(300);
    expect(portals().length).withContext('滑鼠點選項').toBe(0);
  }));

  it('提示看得到時按 Esc：只關提示，外層收不到；再按一次才往外傳', fakeAsync(() => {
    let outer = 0;
    const onDoc = (e: KeyboardEvent) => { if (e.key === 'Escape') outer++; };
    document.addEventListener('keydown', onDoc);
    try {
      render();
      keyboard();
      moveFocus(button());
      tick(300);
      button().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      tick();
      expect(portals().length).toBe(0);
      expect(outer).withContext('第一次').toBe(0);
      expect(document.activeElement).withContext('焦點不動').toBe(button());
      button().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(outer).withContext('第二次').toBe(1);
    } finally {
      document.removeEventListener('keydown', onDoc);
    }
  }));

  it('載入中：Tab 停得到，用鍵盤移到時顯示提示', fakeAsync(() => {
    render({ loading: true });
    keyboard();
    moveFocus(button());
    tick(300);
    expect(document.activeElement).toBe(button());
    expect(portals().length).toBe(1);
  }));

  it('停用：Tab 跳過（停不到，也就不因為焦點顯示）；滑過照常顯示', fakeAsync(() => {
    render({ disabled: true });
    keyboard();
    moveFocus(button());
    expect(document.activeElement).not.toBe(button());
    wrap().dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(portals().length).toBe(1);
    wrap().dispatchEvent(new MouseEvent('mouseleave'));
    tick();
  }));
});

/**
 * 2026-12-28 第一輪審查的修正：按下就收、提示互斥、放在選單裡時 Esc 照選單、真的選單用 Enter 關掉、切視窗回來
 */
@Component({
  standalone: true,
  imports: [IconBtnComponent, ActionMenuComponent, MenuItemComponent],
  template: `
    <button class="before" type="button">前</button>
    <app-icon-btn class="a" tooltip="新增" ariaLabel="新增"></app-icon-btn>
    <app-icon-btn class="b" tooltip="刪除" ariaLabel="刪除"></app-icon-btn>
    <app-icon-btn class="c" [tooltip]="copied ? '已複製' : '複製'" ariaLabel="複製" (btnClick)="copied = true"></app-icon-btn>
    <div style="position: relative">
      <app-icon-btn class="m" tooltip="更多" ariaLabel="更多" ariaHaspopup="menu" (btnClick)="open = !open"></app-icon-btn>
      @if (open) {
        <app-action-menu (closeMenu)="open = false; closes = closes + 1">
          @if (grid) {
            <app-icon-btn class="swatch" tooltip="紅色" ariaLabel="紅色 文字顏色" (btnClick)="open = false"></app-icon-btn>
          } @else {
            <app-menu-item class="item" label="複製" (itemClick)="open = false"></app-menu-item>
          }
        </app-action-menu>
      }
    </div>
    <button class="after" type="button">後</button>
  `,
})
class ReviewHostComponent {
  copied = false;
  open = false;
  grid = false;
  closes = 0;
}

describe('IconBtnComponent — 第一輪審查修正', () => {
  let fixture: ComponentFixture<ReviewHostComponent>;
  const q = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement;
  const btnIn = (sel: string) => (document.querySelector(`${sel} button.icon-btn`) as HTMLButtonElement);
  const portals = () => Array.from(document.body.querySelectorAll('app-tooltip-portal')) as HTMLElement[];
  const texts = () => portals().map((p) => p.textContent!.trim());
  const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  const keyboard = (key = 'Tab') => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

  function render(patch: Partial<ReviewHostComponent> = {}): void {
    fixture = TestBed.createComponent(ReviewHostComponent);
    Object.assign(fixture.componentInstance, patch);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  }

  afterEach(() => {
    moveFocus(null);
    fixture?.destroy();
    fixture?.nativeElement.remove();
    portals().forEach((p) => p.remove());
  });

  it('用鍵盤移到後按下（這裡直接送點擊；在按鈕上按 Enter、空白鍵，瀏覽器也是送點擊，範例網站的檢查用真的 Enter 量）：提示收起，焦點留著。打開的浮層沒把焦點搬走時，提示不會浮在上面', fakeAsync(() => {
    render();
    keyboard();
    moveFocus(btnIn('.a'));
    tick(300);
    expect(texts()).withContext('鍵盤移到').toEqual(['新增']);
    keyboard('Enter');
    btnIn('.a').click();
    tick();
    expect(portals().length).withContext('按下').toBe(0);
    expect(document.activeElement).toBe(btnIn('.a'));
  }));

  it('提示互斥：鍵盤叫出的提示開著時，滑過另一顆，前一顆的收起，不會疊在一起', fakeAsync(() => {
    render();
    keyboard();
    moveFocus(btnIn('.a'));
    tick(300);
    q('.b .icon-btn-wrap').dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(texts()).toEqual(['刪除']);
    q('.b .icon-btn-wrap').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
  }));

  it('放在選單（app-action-menu）裡：提示看得到時按 Esc 照選單的規則直接關選單（同 app-menu-item），不先只關提示', fakeAsync(() => {
    render({ grid: true });
    keyboard();
    moveFocus(btnIn('.m'));
    tick(300);
    keyboard('Enter');
    btnIn('.m').click();
    fixture.detectChanges();
    tick(50);
    moveFocus(btnIn('.swatch'));
    tick(300);
    expect(texts()).withContext('色票的提示').toContain('紅色');
    btnIn('.swatch').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    tick(300);
    expect(fixture.componentInstance.closes).withContext('第一次 Esc 就關選單').toBe(1);
    expect(texts()).not.toContain('紅色');
    flush();
  }));

  it('不在選單裡的照舊：第一次 Esc 只關提示（app-button、app-select 的慣例）', fakeAsync(() => {
    render();
    let outer = 0;
    const onDoc = (e: KeyboardEvent) => { if (e.key === 'Escape') outer++; };
    document.addEventListener('keydown', onDoc);
    try {
      keyboard();
      moveFocus(btnIn('.a'));
      tick(300);
      btnIn('.a').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(outer).toBe(0);
      expect(portals().length).toBe(0);
    } finally {
      document.removeEventListener('keydown', onDoc);
    }
  }));

  it('真的選單：用 Enter 選了選項關掉，焦點回到按鈕，提示出現', fakeAsync(() => {
    render();
    keyboard();
    moveFocus(btnIn('.m'));
    tick(300);
    keyboard('Enter');
    btnIn('.m').click();
    fixture.detectChanges();
    tick(50);
    // 選單的內容搬到 body 底下，從整頁找
    const item = document.querySelector('app-menu-item.item button') as HTMLElement;
    moveFocus(item);
    tick(300);
    item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    tick(300);
    expect(fixture.componentInstance.open).withContext('選單關了').toBeFalse();
    expect(document.activeElement).withContext('焦點回到按鈕').toBe(btnIn('.m'));
    tick(300);
    expect(texts()).toContain('更多');
    flush();
  }));

  it('滑鼠點過按鈕，再 Cmd+Tab 切到別的視窗又切回來：提示不跳出', fakeAsync(() => {
    render();
    pointer();
    moveFocus(btnIn('.a'));
    tick(300);
    // 頁面只收到 Cmd；切回來時瀏覽器把焦點還給按鈕（blur、focusout 不帶 relatedTarget，再 focus、focusin）
    keyboard('Meta');
    const b = btnIn('.a');
    b.dispatchEvent(new FocusEvent('blur'));
    b.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    b.dispatchEvent(new FocusEvent('focus'));
    b.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    tick(300);
    expect(portals().length).toBe(0);
  }));

  // 2026-12-28 第二輪審查
  describe('第二輪審查修正', () => {
    let outer = 0;
    const onDoc = (e: KeyboardEvent) => { if (e.key === 'Escape') outer++; };
    const esc = (target: HTMLElement) => target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const key = (k: string, init: KeyboardEventInit = {}) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...init }));
    const leaveWindow = () => {
      moveFocus(null);
      window.dispatchEvent(new FocusEvent('blur'));
    };
    const comeBack = (to: HTMLElement) => {
      window.dispatchEvent(new FocusEvent('focus'));
      moveFocus(to);
    };

    beforeEach(() => {
      outer = 0;
      document.addEventListener('keydown', onDoc);
    });
    afterEach(() => {
      document.removeEventListener('keydown', onDoc);
      pointer();
    });

    it('滑過出現提示、用滑鼠點下去（Chrome、Firefox 焦點到按鈕）、滑鼠不動按 Esc：這次 Esc 傳給外層（關得掉按鈕打開的浮層），提示也關', fakeAsync(() => {
      render();
      q('.a .icon-btn-wrap').dispatchEvent(new MouseEvent('mouseenter'));
      tick(300);
      expect(texts()).withContext('滑過').toEqual(['新增']);
      pointer();
      moveFocus(btnIn('.a'));
      btnIn('.a').click();
      tick();
      esc(btnIn('.a'));
      tick();
      expect(outer).withContext('外層收到').toBe(1);
      expect(portals().length).withContext('提示關了').toBe(0);
    }));

    it('用鍵盤移到「複製」按下，字變成「已複製」：提示收起後顯示新的字', fakeAsync(() => {
      render();
      keyboard();
      moveFocus(btnIn('.c'));
      tick(300);
      expect(texts()).toEqual(['複製']);
      // 真的瀏覽器裡，按鈕自己的點擊處理一結束 Angular 就更新畫面（還沒冒泡到外框）；程式送的點擊不會，這裡照那個時間點手動更新
      const cdAfterButton = () => fixture.detectChanges();
      btnIn('.c').addEventListener('click', cdAfterButton);
      keyboard('Enter');
      btnIn('.c').click();
      btnIn('.c').removeEventListener('click', cdAfterButton);
      tick(300);
      expect(texts()).toEqual(['已複製']);
      expect(document.activeElement).toBe(btnIn('.c'));
    }));

    it('滑鼠點過按鈕，Ctrl+Shift+Tab 切到前一個分頁（頁面收到 Shift）再切回來：提示不跳出', fakeAsync(() => {
      render();
      pointer();
      moveFocus(btnIn('.a'));
      tick(300);
      key('Control', { ctrlKey: true });
      key('Shift', { ctrlKey: true, shiftKey: true });
      leaveWindow();
      comeBack(btnIn('.a'));
      tick(300);
      expect(portals().length).toBe(0);
    }));

    it('用鍵盤按下打開不搬焦點的浮層，切到別的視窗再切回來：提示不會又浮上來，第一次 Esc 傳給外層', fakeAsync(() => {
      render();
      keyboard();
      moveFocus(btnIn('.a'));
      tick(300);
      keyboard('Enter');
      btnIn('.a').click();
      tick();
      key('Meta', { metaKey: true });
      leaveWindow();
      comeBack(btnIn('.a'));
      tick(300);
      expect(portals().length).withContext('切回來').toBe(0);
      esc(btnIn('.a'));
      tick();
      expect(outer).toBe(1);
    }));
  });
});

describe('IconBtnComponent — tabIndex（表格、工具列由外層管理焦點）', () => {
  it('預設不輸出，設 -1 落在內層按鈕上、還點得到', () => {
    TestBed.configureTestingModule({ imports: [IconBtnComponent] });
    const fixture = TestBed.createComponent(IconBtnComponent);
    fixture.componentRef.setInput('ariaLabel', '編輯');
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button.icon-btn') as HTMLButtonElement;
    expect(button.hasAttribute('tabindex')).toBeFalse();
    fixture.componentRef.setInput('tabIndex', -1);
    fixture.detectChanges();
    expect(button.getAttribute('tabindex')).toBe('-1');
    let clicks = 0;
    fixture.componentInstance.btnClick.subscribe(() => clicks++);
    button.click();
    expect(clicks).toBe(1);
  });
});
