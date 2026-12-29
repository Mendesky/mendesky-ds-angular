import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ButtonComponent } from './components/button/button.component';
import { DialogComponent } from './components/dialog/dialog.component';
import { InlineConfirmComponent } from './components/inline-confirm/inline-confirm.component';
import { NumberListComponent } from './components/number-list/number-list.component';
import { NavSection, StepperComponent } from './components/stepper/stepper.component';
import { emulateStateCascade } from './testing/state-cascade';

/**
 * 危險色改深紅（2026-12-28）：原本的 #ff7373 配白字只有 2.64:1。
 * 危險按鈕平常 Red 85（#c94848）、滑過 Red 90（#a53b3b）、按下 Red 100（#812e2e）；
 * --button/warning 這個 token 也改成 #c94848，讀它的步驟列警告、行內確認必填圖示跟著變。
 * 滑過、按下用 emulateStateCascade 把 :hover、:active 換成 class 來量（Karma 進不去真的滑過）；
 * 真的滑鼠、鍵盤由 scripts/check-button-colors.mjs 在範例網站量。
 */
const RED_85 = 'rgb(201, 72, 72)';
const RED_90 = 'rgb(165, 59, 59)';
const RED_100 = 'rgb(129, 46, 46)';
const WHITE = 'rgb(255, 255, 255)';
const CLEAR = 'rgba(0, 0, 0, 0)';

const rgb = (s: string): number[] => (s.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
const lum = (s: string): number => {
  const [r, g, b] = rgb(s).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

@Component({
  standalone: true,
  imports: [ButtonComponent, NumberListComponent, StepperComponent, InlineConfirmComponent, DialogComponent],
  template: `
    <div style="background: #ffffff; padding: 8px">
      <app-button data-testid="filled" variant="filled" color="danger" text="刪除" leftIcon="Trash-Del"></app-button>
      <app-button data-testid="filled-desc" variant="filled" color="danger" text="刪除" description="刪除後無法復原"></app-button>
      <app-button data-testid="filled-key" variant="filled" color="danger" text="刪除" shortcut="⌘K"></app-button>
      <app-button data-testid="filled-off" variant="filled" color="danger" text="刪除" [disabled]="true"></app-button>
      <app-button data-testid="filled-desc-off" variant="filled" color="danger" text="刪除" description="刪除後無法復原" [disabled]="true"></app-button>
      <app-button data-testid="filled-desc-soft-off" variant="filled" color="danger" text="刪除" description="刪除後無法復原" [disabled]="true" [clickableWhenDisabled]="true"></app-button>
      <app-button data-testid="filled-busy" variant="filled" color="danger" text="刪除" [loading]="true" loadingText="刪除中"></app-button>
      <app-button data-testid="ghost" variant="ghost" color="danger" text="刪除" leftIcon="Trash-Del"></app-button>
      <app-button data-testid="ghost-desc" variant="ghost" color="danger" text="刪除" description="刪除後無法復原"></app-button>
      <app-button data-testid="ghost-off" variant="ghost" color="danger" text="刪除" [disabled]="true"></app-button>
      <app-button data-testid="primary" variant="filled" color="primary" text="儲存"></app-button>
      <app-number-list size="S" text="檔案名稱.pdf" [actions]="['view', 'delete']"></app-number-list>
      <app-stepper variant="nav" [navSections]="nav" activePage="c" [expandedPageIds]="['b']" [validationTriggeredIds]="['a', 'b1']"></app-stepper>
      <app-inline-confirm label="確認事項" checkLabel="我已確認" requirement="required"></app-inline-confirm>
      <app-dialog class="d-warning" [isOpen]="open" propClass="Warning" header="確定要刪除嗎？" content="刪除後無法復原。" confirmText="確認刪除" cancelText="取消"></app-dialog>
    </div>
  `,
})
class DangerHostComponent {
  open = false;
  nav: NavSection[] = [{
    pages: [
      { id: 'a', num: '1', label: '步驟一' },
      { id: 'b', num: '2', label: '步驟二', subItems: [{ id: 'b1', label: '項目一' }, { id: 'b2', label: '項目二' }] },
      { id: 'c', num: '3', label: '步驟三' },
    ],
  }];
}

describe('危險色改深紅：逐狀態的顏色與對比', () => {
  let fixture: ComponentFixture<DangerHostComponent>;
  let restores: Array<() => void>;
  const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
  const btn = (id: string) => q<HTMLButtonElement>(`app-button[data-testid="${id}"] button`);
  const set = (el: HTMLElement, states: string[]) => {
    el.classList.remove('st-hover', 'st-active', 'st-focus');
    el.classList.add(...states);
    return getComputedStyle(el);
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DangerHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(DangerHostComponent);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    restores = [emulateStateCascade('.btn--filled-danger'), emulateStateCascade('.nl-action-btn')];
  });

  afterEach(() => {
    restores.forEach((r) => r());
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('body > app-dialog').forEach((d) => d.remove());
  });

  it('--button/warning 這個 token 是 #c94848，跟 --button/error 同值', () => {
    const root = getComputedStyle(document.documentElement);
    expect(root.getPropertyValue('--button/warning').trim()).toBe('#c94848');
    expect(root.getPropertyValue('--button/error').trim()).toBe('#c94848');
  });

  it('實心危險按鈕：平常 #c94848、滑過 #a53b3b、按下 #812e2e、鍵盤焦點同平常，都是白字且對比 ≥ 4.5', () => {
    const cases: Array<[string[], string]> = [
      [[], RED_85], [['st-hover'], RED_90], [['st-active'], RED_100], [['st-hover', 'st-active'], RED_100], [['st-focus'], RED_85],
    ];
    for (const id of ['filled', 'filled-desc', 'filled-key']) {
      for (const [states, bg] of cases) {
        const s = set(btn(id), states);
        const ctx = `${id} ${states.join('+') || '平常'}`;
        expect(s.backgroundColor).withContext(`${ctx} 底`).toBe(bg);
        expect(s.color).withContext(`${ctx} 字`).toBe(WHITE);
        expect(contrast(s.color, s.backgroundColor)).withContext(`${ctx} 對比`).toBeGreaterThanOrEqual(4.5);
        // 放進去的內容：圖示、說明、快速鍵提示都跟著按鈕的白字。先確認每種內容真的找到了，不然選擇器寫錯時一格都沒量也會過
        const parts = Array.from(btn(id).querySelectorAll<HTMLElement>('.btn__text, .btn__desc, app-icon, .btn__key'));
        const want = { filled: ['.btn__text', 'app-icon'], 'filled-desc': ['.btn__text', '.btn__desc'], 'filled-key': ['.btn__text', '.btn__key'] }[id]!;
        for (const sel of want) expect(btn(id).querySelector(sel)).withContext(`${ctx} 找得到 ${sel}`).not.toBeNull();
        for (const part of parts) {
          expect(contrast(getComputedStyle(part).color, s.backgroundColor)).withContext(`${ctx} ${part.className || part.tagName}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('實心危險按鈕：鍵盤焦點框還是 DS 的焦點藍，對白底 ≥ 3', () => {
    const s = set(btn('filled'), ['st-focus']);
    expect(s.outlineStyle).toBe('solid');
    expect(contrast(s.outlineColor, WHITE)).toBeGreaterThanOrEqual(3);
  });

  it('無框危險按鈕：平常透明底配 #c94848 字；滑過 #a53b3b、按下 #812e2e 配白字，對比 ≥ 4.5', () => {
    for (const id of ['ghost', 'ghost-desc']) {
      const normal = set(btn(id), []);
      expect([normal.backgroundColor, normal.color]).withContext(`${id} 平常`).toEqual([CLEAR, RED_85]);
      expect(contrast(normal.color, WHITE)).withContext(`${id} 平常對比`).toBeGreaterThanOrEqual(4.5);
      for (const [states, bg] of [[['st-hover'], RED_90], [['st-active'], RED_100], [['st-hover', 'st-active'], RED_100]] as Array<[string[], string]>) {
        const s = set(btn(id), states);
        expect([s.backgroundColor, s.color]).withContext(`${id} ${states.join('+')}`).toEqual([bg, WHITE]);
        const want = { ghost: ['.btn__text', 'app-icon'], 'ghost-desc': ['.btn__text', '.btn__desc'] }[id]!;
        for (const sel of want) expect(btn(id).querySelector(sel)).withContext(`${id} ${states.join('+')} 找得到 ${sel}`).not.toBeNull();
        for (const part of Array.from(btn(id).querySelectorAll<HTMLElement>('.btn__text, .btn__desc, app-icon'))) {
          expect(contrast(getComputedStyle(part).color, s.backgroundColor)).withContext(`${id} ${states.join('+')} ${part.className || part.tagName}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('停用、處理中的危險按鈕跟改之前一樣：灰底，滑過、按下也不變紅', () => {
    for (const id of ['filled-off', 'filled-busy']) {
      for (const states of [[], ['st-hover'], ['st-active']]) {
        expect(set(btn(id), states).backgroundColor).withContext(`${id} ${states.join('+') || '平常'}`).toBe('rgb(231, 231, 231)');
      }
    }
    for (const states of [[], ['st-hover'], ['st-active']]) {
      expect(set(btn('ghost-off'), states).backgroundColor).withContext(`ghost-off ${states.join('+') || '平常'}`).not.toBe(RED_90);
      expect(set(btn('ghost-off'), states).backgroundColor).withContext(`ghost-off ${states.join('+') || '平常'}`).not.toBe(RED_100);
    }
  });

  it('雙行模式的實心危險按鈕：停用、停用但可點時不套白字，還是灰底、深色標題、灰色說明', () => {
    for (const id of ['filled-desc-off', 'filled-desc-soft-off']) {
      for (const states of [[], ['st-hover'], ['st-active']]) {
        const ctx = `${id} ${states.join('+') || '平常'}`;
        expect(set(btn(id), states).backgroundColor).withContext(`${ctx} 底`).toBe('rgb(231, 231, 231)');
        expect(getComputedStyle(btn(id).querySelector('.btn__text')!).color).withContext(`${ctx} 標題`).toBe('rgb(28, 28, 46)');
        expect(getComputedStyle(btn(id).querySelector('.btn__desc')!).color).withContext(`${ctx} 說明`).toBe('rgb(147, 147, 147)');
      }
    }
  });

  it('別的顏色沒被動到：主要按鈕平常、滑過、按下還是三階深藍', () => {
    expect(set(btn('primary'), []).backgroundColor).toBe('rgb(26, 100, 137)');
    expect(set(btn('primary'), ['st-hover']).backgroundColor).toBe('rgb(40, 126, 169)');
    expect(set(btn('primary'), ['st-active']).backgroundColor).toBe('rgb(15, 74, 103)');
  });

  it('確認視窗 Warning 的確認鈕：平常 #c94848、滑過 #a53b3b、按下 #812e2e 配白字', () => {
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    const confirm = q<HTMLButtonElement>('app-dialog.d-warning .dialog-actions .btn--filled-danger');
    expect(confirm).withContext('Warning 的確認鈕是實心危險按鈕').not.toBeNull();
    for (const [states, bg] of [[[], RED_85], [['st-hover'], RED_90], [['st-active'], RED_100]] as Array<[string[], string]>) {
      const s = set(confirm, states);
      expect([s.backgroundColor, s.color]).withContext(states.join('+') || '平常').toEqual([bg, WHITE]);
    }
  });

  it('編號清單的刪除鈕：平常 #c94848、滑過 #a53b3b 配白字，滑過不再套變暗濾鏡；灰色鈕滑過照舊變暗', () => {
    const red = q('.nl-action-btn--red');
    const normal = set(red, []);
    expect([normal.backgroundColor, normal.color, normal.filter]).toEqual([RED_85, WHITE, 'none']);
    expect(contrast(normal.color, normal.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    const hover = set(red, ['st-hover']);
    expect([hover.backgroundColor, hover.color, hover.filter]).toEqual([RED_90, WHITE, 'none']);
    const grey = q('.nl-action-btn--grey');
    expect(set(grey, ['st-hover']).filter).toBe('brightness(0.93)');
    expect(set(grey, []).backgroundColor).toBe('rgb(241, 243, 245)');
  });

  it('步驟列：警告圓圈的字和框線、子項目警告圓點的框線是 #c94848，對白底 ≥ 4.5', () => {
    const pill = getComputedStyle(q('.sn-pill-num--warning'));
    expect([pill.color, pill.borderTopColor]).toEqual([RED_85, RED_85]);
    expect(contrast(pill.color, WHITE)).toBeGreaterThanOrEqual(4.5);
    const dot = getComputedStyle(q('.sn-sub-dot--warning'));
    expect(dot.borderTopColor).toBe(RED_85);
    expect(contrast(dot.borderTopColor, WHITE)).toBeGreaterThanOrEqual(3);
  });

  it('行內確認：必填圖示是 #c94848，對它的底色 ≥ 3', () => {
    const icon = q('.inline-confirm__icon-required');
    const color = getComputedStyle(icon).color;
    expect(color).toBe(RED_85);
    let bg = CLEAR;
    for (let e: HTMLElement | null = icon; e && bg === CLEAR; e = e.parentElement) bg = getComputedStyle(e).backgroundColor;
    expect(contrast(color, bg)).toBeGreaterThanOrEqual(3);
  });
});
