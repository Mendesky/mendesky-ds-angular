import { ApplicationRef, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { ModalCloseBtnComponent } from './modal-close-btn.component';
import { emulateStateCascade } from '../../testing/state-cascade';

/**
 * 外殼忙碌時 X 自動跟著鎖（2026-12-21，UX-23；使用者選 A）：
 * 使用端只設外殼的 busy，X、Esc、遮罩一起鎖。X 改用 aria-disabled，焦點在 X 上時留著、不會掉出對話框；
 * 原生停用本來做掉的事（點擊、Enter、空白、按住連發、滑過底色、強制色彩）這裡自己做（Pattern 46）。
 * 使用端自己設的 disabled 照舊是原生停用。
 */
@Component({
  standalone: true,
  imports: [ModalShellComponent, ModalCloseBtnComponent],
  host: { '(document:keydown)': 'docKeys.push($event.key)' },
  template: `
    <app-modal-shell [isOpen]="true" ariaLabel="外殼" [busy]="busy">
      <app-modal-close-btn class="x" [disabled]="disabled" (closeClick)="closes = closes + 1"></app-modal-close-btn>
      <button class="other" type="button">其他</button>
    </app-modal-shell>
  `,
})
class BusyHostComponent {
  busy = false;
  disabled = false;
  closes = 0;
  docKeys: string[] = [];
}

describe('ModalCloseBtnComponent — 外殼忙碌時自動鎖', () => {
  let fixture: ComponentFixture<BusyHostComponent>;
  let host: BusyHostComponent;
  let appRef: ApplicationRef;

  // 外殼把內容搬到 body，從 document 找
  const x = () => document.querySelector('app-modal-close-btn.x button') as HTMLButtonElement;
  const other = () => document.querySelector('button.other') as HTMLButtonElement;
  const twoFrames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const key = (type: 'keydown' | 'keyup', k: string, repeat = false): KeyboardEvent => {
    const e = new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true, repeat });
    x().dispatchEvent(e);
    return e;
  };

  function render(): void {
    fixture.detectChanges();
    appRef.tick();
  }

  function set(changes: Partial<BusyHostComponent>): void {
    Object.assign(host, changes);
    render();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [BusyHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(BusyHostComponent);
    host = fixture.componentInstance;
    appRef = TestBed.inject(ApplicationRef);
    document.body.appendChild(fixture.nativeElement);
    render();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('外殼不忙碌：X 照常可按，沒有 aria-disabled', () => {
    x().click();
    expect(host.closes).toBe(1);
    expect(x().hasAttribute('aria-disabled')).toBeFalse();
  });

  it('外殼忙碌：X 是 aria-disabled，不是原生停用；點了不送 closeClick', () => {
    set({ busy: true });
    expect(x().getAttribute('aria-disabled')).toBe('true');
    expect(x().disabled).withContext('不是原生停用').toBeFalse();
    x().click();
    expect(host.closes).toBe(0);
  });

  it('外殼忙碌：點 X 的 click 不往外傳（頁面的 click 監聽收不到）；不忙碌時照常往外傳', () => {
    let reached = 0;
    const onDocClick = (e: Event) => { if (x().contains(e.target as Node)) reached++; };
    document.addEventListener('click', onDocClick);
    try {
      x().click();
      expect(reached).withContext('不忙碌：往外傳').toBe(1);
      set({ busy: true });
      x().click();
      expect(reached).withContext('忙碌：不往外傳').toBe(1);
    } finally {
      document.removeEventListener('click', onDocClick);
    }
  });

  it('外殼忙碌：報讀名稱不變', () => {
    set({ busy: true });
    expect(x().getAttribute('aria-label')).toBe('關閉');
  });

  it('焦點在 X 上時外殼開始忙碌：焦點留在 X 上', async () => {
    x().focus();
    expect(document.activeElement).toBe(x());
    set({ busy: true });
    // 瀏覽器在下一次更新畫面時才把焦點從停用的元素移走：等兩幀再看
    await twoFrames();
    expect(document.activeElement).withContext('焦點留在 X 上').toBe(x());
  });

  for (const k of ['Enter', ' ']) {
    it(`外殼忙碌時在 X 上按${k === ' ' ? '空白' : 'Enter'}：不觸發、不往外傳`, () => {
      set({ busy: true });
      x().focus();
      host.docKeys = [];
      const down = key('keydown', k);
      const up = key('keyup', k);
      expect(down.defaultPrevented).withContext('keydown').toBeTrue();
      expect(up.defaultPrevented).withContext('keyup').toBeTrue();
      expect(host.docKeys).withContext('頁面的 keydown 收不到').toEqual([]);
      expect(host.closes).toBe(0);
    });
  }

  it('忙碌中按下 Enter、忙碌結束時還按著：連發的 Enter 不觸發，放開後恢復', () => {
    set({ busy: true });
    x().focus();
    key('keydown', 'Enter');
    set({ busy: false });
    expect(key('keydown', 'Enter', true).defaultPrevented).withContext('連發被擋').toBeTrue();
    key('keyup', 'Enter');
    expect(key('keydown', 'Enter').defaultPrevented).withContext('放開後再按，不擋').toBeFalse();
  });

  it('忙碌中按住空白、Tab 離開再回來：第一次按空白放開時不被擋', () => {
    set({ busy: true });
    x().focus();
    key('keydown', ' ');
    other().focus(); // 焦點移走，X 收不到空白的 keyup
    // 瀏覽器視窗沒有焦點時 focus() 不發 blur（CI 常見），自己補送一次；真的 blur 也發了的話，清兩次結果一樣
    x().dispatchEvent(new FocusEvent('blur'));
    set({ busy: false });
    x().focus();
    key('keydown', ' ');
    expect(key('keyup', ' ').defaultPrevented).withContext('放開時不擋').toBeFalse();
  });

  it('使用端自己設 disabled、外殼也忙碌：照舊是原生停用', () => {
    set({ busy: true, disabled: true });
    expect(x().disabled).toBeTrue();
    expect(x().hasAttribute('aria-disabled')).toBeFalse();
  });

  it('外殼忙碌結束：X 恢復可按', () => {
    set({ busy: true });
    set({ busy: false });
    expect(x().hasAttribute('aria-disabled')).toBeFalse();
    x().click();
    expect(host.closes).toBe(1);
  });

  it('外殼忙碌時滑過：不顯示滑過的底色，游標是不可按', () => {
    set({ busy: true });
    const restore = emulateStateCascade('.modal-close-btn');
    try {
      x().classList.add('st-hover');
      const cs = getComputedStyle(x());
      expect(cs.backgroundColor).withContext('沒有滑過底色').toBe('rgba(0, 0, 0, 0)');
      expect(cs.cursor).toBe('not-allowed');
    } finally {
      x().classList.remove('st-hover');
      restore();
    }
  });

  // 原生停用拿不到焦點，整顆半透明沒關係；aria-disabled 焦點留在 X 上，整顆半透明會讓焦點框（outline）也淡一半。
  // 所以只讓圖示變淡，按鈕本身不透明，焦點框維持原色（同 app-button 停用但可點）
  it('外殼忙碌：只有圖示變淡（跟原生停用一樣淡），按鈕本身不透明，焦點框維持原色', () => {
    set({ busy: true });
    const icon = x().querySelector('app-icon') as HTMLElement;
    expect(getComputedStyle(x()).opacity).withContext('按鈕本身').toBe('1');
    expect(getComputedStyle(icon).opacity).withContext('圖示').toBe('0.5');
  });

  it('強制色彩：外殼忙碌時 X 是系統停用字色 GrayText（跟原生停用一樣）', () => {
    set({ busy: true });
    const probe = document.createElement('span');
    probe.style.color = 'GrayText';
    document.body.appendChild(probe);
    const restore = emulateStateCascade('.modal-close-btn', { forcedColors: true });
    try {
      expect(getComputedStyle(x()).color).toBe(getComputedStyle(probe).color);
    } finally {
      restore();
      probe.remove();
    }
  });
});
