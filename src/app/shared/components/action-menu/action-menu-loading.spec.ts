import { Component } from '@angular/core';
import { ComponentFixture, ComponentFixtureAutoDetect, TestBed } from '@angular/core/testing';
import { ActionMenuComponent } from './action-menu.component';
import { MenuItemComponent } from '../menu-item/menu-item.component';
import { finishAnimations } from '../../testing/animations';

/**
 * 選單打開時內容還在載入（例如使用者的權限還沒回來）：先顯示骨架列，內容回來再換上選項。
 * 使用端照規格：載入中不放選項，loading 變 false 的同一次畫面更新放進選項。
 * 載入失敗時只放一項「重試」（設 keepMenuOpen），按了變回載入中、選單不關。
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="loading-wrap" [style.position]="'fixed'" [style.top.px]="triggerTop" [style.right.px]="40">
      <button type="button" #trig data-testid="trigger" aria-haspopup="menu" [attr.aria-expanded]="open">⋯</button>
    </div>
    <button type="button" data-testid="elsewhere" [style.position]="'fixed'" [style.top.px]="10" [style.left.px]="10">別處</button>
    @if (open) {
      <app-action-menu [ariaLabel]="label" [anchorEl]="trig" [align]="'right'"
        [loading]="loading" [loadingRows]="rows" (closeMenu)="onClose()">
        @if (!loading) {
          @if (failed) {
            <app-menu-item label="重試" description="可用操作載入失敗" [keepMenuOpen]="retryKeepsOpen"
              (itemClick)="retry()"></app-menu-item>
          } @else {
            @for (o of options; track o) {
              <app-menu-item [label]="o" (itemClick)="picks.push(o)"></app-menu-item>
            }
          }
        }
      </app-action-menu>
    }
  `,
})
class LoadingMenuHostComponent {
  open = false;
  loading = true;
  failed = false;
  retryKeepsOpen = true;
  label = '更多操作';
  rows = 6;
  options = ['開啟', '複製連結', '共用'];
  triggerTop = 200;
  picks: string[] = [];
  closeCount = 0;
  retries = 0;

  onClose(): void {
    this.closeCount++;
    this.open = false;
  }

  retry(): void {
    this.retries++;
    this.failed = false;
    this.loading = true;
  }
}

/**
 * 選項旁邊的面板：外框自己寫 role="dialog" 和 aria-label，裡面是一般按鈕（不是 app-menu-item），
 * 讀取設定時設 loading
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent],
  template: `
    <button type="button" #trig data-testid="panel-trigger" [style.position]="'fixed'" [style.top.px]="120" [style.left.px]="40">匯出設定</button>
    @if (open) {
      <app-action-menu role="dialog" aria-label="匯出設定" [ariaLabel]="label" [anchorEl]="trig" [autoCloseOnAction]="false" [loading]="loading">
        @if (!loading) {
          <button type="button" data-testid="panel-apply">套用</button>
        }
      </app-action-menu>
    }
  `,
})
class DialogPanelHostComponent {
  open = false;
  loading = true;
  /** 規格要旁邊面板不要用 ariaLabel；有人用了，載入完也要還原成外框原本寫的 aria-label */
  label = '';
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const wait = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms));

function press(key: string): KeyboardEvent {
  const target = (document.activeElement as HTMLElement) ?? document.body;
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

const viewportHeight = (): number => window.visualViewport?.height ?? window.innerHeight;
const easeEnter = (): string =>
  getComputedStyle(document.documentElement).getPropertyValue('--ease-enter').trim()
  || 'cubic-bezier(0.215, 0.61, 0.355, 1)';

describe('ActionMenuComponent — 載入中（loading／loadingRows）', () => {
  let fixture: ComponentFixture<LoadingMenuHostComponent>;
  const menu = () => document.querySelector('app-action-menu') as HTMLElement;
  const skeletonRows = () => Array.from(document.querySelectorAll('[data-testid="action-menu-skeleton-row"]'));
  const items = () => Array.from(menu().querySelectorAll<HTMLElement>('app-menu-item button'));
  const trigger = () => document.querySelector('[data-testid="trigger"]') as HTMLElement;
  // 打開的縮放動畫（150ms）、載入完成的高度補間（300ms）要量終點時，用 finishAnimations() 直接跳到終點，不等時間（見它的說明）

  async function openMenu(patch: Partial<LoadingMenuHostComponent> = {}): Promise<void> {
    fixture = TestBed.createComponent(LoadingMenuHostComponent);
    Object.assign(fixture.componentInstance, patch);
    fixture.detectChanges();
    trigger().focus();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await wait();
  }

  function finishLoading(): void {
    fixture.componentInstance.loading = false;
    fixture.detectChanges();
  }

  function reducedMotion(): void {
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) => {
      if (q.includes('prefers-reduced-motion')) return { matches: true, media: q } as MediaQueryList;
      return real(q);
    });
  }

  afterEach(() => {
    fixture?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  describe('載入中', () => {
    it('骨架列數＝loadingRows，沒有任何選項；骨架列不給報讀軟體念', async () => {
      await openMenu({ rows: 4 });
      expect(skeletonRows().length).toBe(4);
      expect(items().length).toBe(0);
      expect(skeletonRows().every(r => r.getAttribute('aria-hidden') === 'true')).toBeTrue();
    });

    it('外框是選單：role="menu"、tabindex="-1"、aria-busy="true"、名稱加「載入中」', async () => {
      await openMenu();
      expect(menu().getAttribute('role')).toBe('menu');
      expect(menu().getAttribute('tabindex')).toBe('-1');
      expect(menu().getAttribute('aria-busy')).toBe('true');
      expect(menu().getAttribute('aria-label')).toBe('更多操作，載入中');
    });

    it('沒設 ariaLabel：外框名稱退回「載入中」，報讀軟體還是念得出在載入', async () => {
      await openMenu({ label: '' });
      expect(menu().getAttribute('role')).toBe('menu');
      expect(menu().getAttribute('aria-label')).toBe('載入中');

      finishLoading();
      await wait(30);
      expect(menu().hasAttribute('aria-label')).withContext('內容回來後不留「載入中」').toBeFalse();
    });

    it('打開時焦點移到外框（報讀軟體念出「更多操作，載入中」，Esc 也收得到）', async () => {
      await openMenu();
      expect(document.activeElement).toBe(menu());
    });

    it('Esc：關閉、焦點回觸發鈕', async () => {
      await openMenu();
      press('Escape');
      expect(fixture.componentInstance.closeCount).toBe(1);
      expect(document.activeElement).toBe(trigger());
    });

    it('方向鍵、Enter 不出錯，選單照開著', async () => {
      await openMenu();
      press('ArrowDown');
      press('Enter');
      expect(fixture.componentInstance.closeCount).toBe(0);
      expect(document.activeElement).toBe(menu());
    });
  });

  describe('內容回來', () => {
    it('骨架消失、選項出現、aria-busy 拿掉、名稱還原、焦點到第一項', async () => {
      await openMenu();
      expect(skeletonRows().length).withContext('骨架要先出現過').toBe(6);

      finishLoading();
      await wait(30);

      expect(skeletonRows().length).toBe(0);
      expect(items().length).toBe(3);
      expect(menu().hasAttribute('aria-busy')).toBeFalse();
      expect(menu().getAttribute('aria-label')).toBe('更多操作');
      expect(menu().getAttribute('role')).toBe('menu');
      expect(document.activeElement).toBe(items()[0]);
    });

    it('內容換上的那一次畫面更新：焦點留在外框，不會先掉到 body（報讀軟體不會念到離開選單）', async () => {
      await openMenu();
      expect(document.activeElement).toBe(menu());
      // 使用端常在同一次更新裡讀版面（例如量位置），這時外框要還是可以聚焦的
      fixture.componentInstance.loading = false;
      fixture.detectChanges();
      void menu().offsetHeight;
      expect(document.activeElement).withContext('換上選項的同一刻').toBe(menu());
      expect(menu().getAttribute('tabindex')).toBe('-1');
      await wait(30);
      expect(document.activeElement).toBe(items()[0]);
    });

    it('載入中使用者已經把焦點移到別處：內容回來不搶回焦點', async () => {
      await openMenu();
      const elsewhere = document.querySelector('[data-testid="elsewhere"]') as HTMLElement;
      elsewhere.focus();

      finishLoading();
      await wait(30);

      expect(document.activeElement).toBe(elsewhere);
    });

    it('高度從骨架補間到內容：300ms、var(--ease-enter)', async () => {
      await openMenu();
      finishAnimations(); // 打開的縮放動畫跳到終點
      const before = menu().offsetHeight;
      const animate = spyOn(Element.prototype, 'animate').and.callThrough();

      finishLoading();
      await Promise.resolve();

      const call = animate.calls.all().find(c => c.object === menu());
      expect(call).withContext('外框要播高度補間').toBeDefined();
      const [frames, opts] = call!.args as [Keyframe[], KeyframeAnimationOptions];
      expect(opts.duration).toBe(300);
      expect(opts.easing).toBe(easeEnter());
      expect(frames[0]['height']).toBe(`${before}px`);
      // 補間第一幀量到的是起點高度；跳到終點再量內容的最終高度。
      // 補間結束時元件才拿掉 overflow:hidden（onfinish）；跳到終點後，這個事件要等下一次畫畫面才送出
      finishAnimations();
      await nextFrame();
      expect(frames[1]['height']).toBe(`${menu().offsetHeight}px`);
      expect(menu().offsetHeight).toBeLessThan(before);
      expect(menu().style.overflow).withContext('補間時的 overflow:hidden 放完要拿掉').toBe('');
    });

    it('選項淡入：外框加上 am-revealing，放完拿掉', async () => {
      await openMenu();
      finishLoading();
      await Promise.resolve();
      expect(menu().classList).toContain('am-revealing');
      await wait(250);
      expect(menu().classList).not.toContain('am-revealing');
    });

    it('減少動態：沒有高度補間、沒有淡入，直接是最終高度', async () => {
      reducedMotion();
      await openMenu();
      const animate = spyOn(Element.prototype, 'animate').and.callThrough();

      finishLoading();
      await Promise.resolve();

      expect(animate.calls.all().some(c => c.object === menu())).toBeFalse();
      expect(menu().classList).not.toContain('am-revealing');
    });
  });

  describe('邊界', () => {
    it('骨架和內容一樣高（列數＝項數）：不播高度補間', async () => {
      await openMenu({ rows: 3 });
      finishAnimations(); // 打開的縮放動畫跳到終點
      const animate = spyOn(Element.prototype, 'animate').and.callThrough();
      finishLoading();
      await Promise.resolve();
      expect(animate.calls.all().some(c => c.object === menu())).toBeFalse();
    });

    it('loadingRows 小於 1：至少一列骨架', async () => {
      await openMenu({ rows: 0 });
      expect(skeletonRows().length).toBe(1);
    });
  });

  describe('載入失敗的「重試」（keepMenuOpen）：每次事件後都更新畫面，跟真的 App 一樣', () => {
    beforeEach(() => {
      TestBed.configureTestingModule({ providers: [{ provide: ComponentFixtureAutoDetect, useValue: true }] });
    });

    async function openFailed(patch: Partial<LoadingMenuHostComponent> = {}): Promise<void> {
      await openMenu({ failed: true, ...patch });
      finishLoading();
      await wait(30);
      expect(items().length).toBe(1);
    }

    it('滑鼠點「重試」：選單不關，回到骨架、aria-busy 回來', async () => {
      await openFailed();
      items()[0].click();
      await nextFrame();
      await wait(30);
      expect(fixture.componentInstance.retries).toBe(1);
      expect(fixture.componentInstance.closeCount).withContext('選單不關').toBe(0);
      expect(menu()).withContext('選單還在').not.toBeNull();
      expect(skeletonRows().length).toBe(6);
      expect(menu().getAttribute('aria-busy')).toBe('true');
    });

    it('鍵盤 Enter 按「重試」：選單不關，焦點留在外框', async () => {
      await openFailed();
      expect(document.activeElement).toBe(items()[0]);
      press('Enter');
      await nextFrame();
      await wait(30);
      expect(fixture.componentInstance.retries).toBe(1);
      expect(fixture.componentInstance.closeCount).toBe(0);
      expect(document.activeElement).toBe(menu());
    });

    it('沒設 keepMenuOpen 的項目照預設：點了關選單', async () => {
      await openFailed({ retryKeepsOpen: false });
      items()[0].click();
      await wait(30);
      expect(fixture.componentInstance.retries).toBe(1);
      expect(fixture.componentInstance.closeCount).toBe(1);
    });
  });

  describe('重試：內容回來後又變回載入中', () => {
    it('變回載入中後使用者把焦點移到選單外：內容回來不搶回焦點', async () => {
      await openMenu();
      finishLoading();
      await wait(30);
      fixture.componentInstance.loading = true;
      fixture.detectChanges();
      const elsewhere = document.querySelector('[data-testid="elsewhere"]') as HTMLElement;
      elsewhere.focus();
      await nextFrame();
      await wait(30);
      expect(document.activeElement).withContext('載入中不搶').toBe(elsewhere);

      finishLoading();
      await wait(30);
      expect(document.activeElement).withContext('內容回來也不搶').toBe(elsewhere);
    });

    it('焦點所在的選項被拿掉 → 焦點留在外框、aria-busy 回來；再回來時焦點到第一項', async () => {
      await openMenu();
      finishLoading();
      await wait(30);
      expect(document.activeElement).toBe(items()[0]);

      fixture.componentInstance.loading = true;
      fixture.detectChanges();
      await nextFrame();
      await wait(30);
      expect(skeletonRows().length).toBe(6);
      expect(menu().getAttribute('aria-busy')).toBe('true');
      expect(document.activeElement).toBe(menu());

      finishLoading();
      await wait(30);
      expect(document.activeElement).toBe(items()[0]);
    });

    it('變回載入中、下一幀之前就又回來（例如離線時重試幾毫秒就失敗）：焦點移到第一項，不停在外框', async () => {
      await openMenu();
      finishLoading();
      await wait(30);
      expect(document.activeElement).toBe(items()[0]);

      fixture.componentInstance.loading = true;
      fixture.detectChanges();
      await Promise.resolve(); // 焦點所在的選項被拿掉，補回外框（microtask）
      expect(document.activeElement).withContext('選項被拿掉，焦點先補回外框').toBe(menu());

      finishLoading(); // 還沒到下一幀
      await nextFrame();
      await wait(30);
      expect(document.activeElement).withContext('內容回來，焦點到第一項').toBe(items()[0]);
    });
  });

  describe('位置：觸發鈕靠近視窗底部', () => {
    it('內容比骨架高（帶說明的「重試」、骨架只算 1 列）、下面放不下 → 換到上方，不蓋住觸發鈕', async () => {
      // 觸發鈕下方剩約 55px：1 列骨架（約 44px）放得下，帶說明的「重試」（約 70px）放不下
      await openMenu({ triggerTop: viewportHeight() - 76, rows: 1, failed: true });
      finishAnimations(); // 打開的縮放動畫跳到終點
      await nextFrame();
      const t = trigger().getBoundingClientRect();
      expect(menu().getBoundingClientRect().top).withContext('骨架時在下方').toBeGreaterThanOrEqual(t.bottom);

      finishLoading();
      await Promise.resolve(); // 元件在 microtask 裡開始高度補間
      finishAnimations(); // 高度補間跳到終點；結束時重算位置（onfinish）要等下一次畫畫面
      await nextFrame();
      await nextFrame();
      const m = menu().getBoundingClientRect();
      expect(m.height).withContext('內容真的比骨架高').toBeGreaterThan(60);
      expect(m.bottom).withContext('換到觸發鈕上方，沒有蓋住').toBeLessThanOrEqual(t.top + 0.5);
    });

    const GAP = 6;

    it('骨架放不下 → 打開時就在觸發鈕上方；內容變短、下面放得下了也不翻回下方', async () => {
      // 觸發鈕下方剩約 144px：6 列骨架（約 200px）放不下，3 個選項（約 110px）放得下
      await openMenu({ triggerTop: viewportHeight() - 170 });
      finishAnimations(); // 打開的縮放動畫跳到終點
      await nextFrame();
      let m = menu().getBoundingClientRect();
      const t = trigger().getBoundingClientRect();
      expect(m.bottom).withContext('骨架時在觸發鈕上方').toBeLessThanOrEqual(t.top + 0.5);
      expect(m.top).toBeGreaterThanOrEqual(0);

      finishLoading();
      await Promise.resolve(); // 元件在 microtask 裡開始高度補間
      finishAnimations(); // 高度補間跳到終點；結束時重算位置（onfinish）要等下一次畫畫面
      await nextFrame();
      await nextFrame();
      m = menu().getBoundingClientRect();
      expect(m.bottom).withContext('內容回來後仍在觸發鈕上方').toBeLessThanOrEqual(t.top + 0.5);
      expect(Math.abs(m.bottom - (t.top - GAP))).toBeLessThanOrEqual(1);
    });

    it('高度補間的每一幀，選單下緣都貼著觸發鈕上緣（容許 1px）', async () => {
      await openMenu({ triggerTop: viewportHeight() - 60 });
      finishAnimations(); // 打開的縮放動畫跳到終點
      await nextFrame();
      const t = trigger().getBoundingClientRect();

      finishLoading();
      await Promise.resolve();
      const gaps: number[] = [];
      const heights: number[] = [];
      await new Promise<void>((resolve) => {
        const started = performance.now();
        const sample = (): void => {
          const m = menu().getBoundingClientRect();
          gaps.push(Math.abs(m.bottom - (t.top - GAP)));
          heights.push(m.height);
          if (performance.now() - started < 360) requestAnimationFrame(sample);
          else resolve();
        };
        requestAnimationFrame(sample);
      });

      expect(new Set(heights.map(h => Math.round(h))).size).withContext('要真的有補間（高度有變化）').toBeGreaterThan(2);
      expect(Math.max(...gaps)).withContext(`每幀下緣誤差 ${gaps.map(g => g.toFixed(1)).join(',')}`).toBeLessThanOrEqual(1);
    });

    it('觸發鈕在畫面中間：往下開，上緣在觸發鈕下緣之下', async () => {
      await openMenu({ triggerTop: 120 });
      finishAnimations(); // 打開的縮放動畫跳到終點
      await nextFrame();
      const m = menu().getBoundingClientRect();
      expect(m.top).toBeGreaterThanOrEqual(trigger().getBoundingClientRect().bottom);
    });
  });
});

describe('ActionMenuComponent — 外框自己寫了 role 的旁邊面板設 loading', () => {
  let fixture: ComponentFixture<DialogPanelHostComponent>;
  const panel = () => document.querySelector('app-action-menu') as HTMLElement;

  async function openPanel(label = ''): Promise<void> {
    fixture = TestBed.createComponent(DialogPanelHostComponent);
    fixture.componentInstance.label = label;
    fixture.detectChanges();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await wait();
  }

  afterEach(() => {
    fixture?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('載入中：保留使用端的 role="dialog" 和 aria-label，加 aria-busy 和 tabindex="-1"', async () => {
    await openPanel();
    expect(panel().getAttribute('role')).toBe('dialog');
    expect(panel().getAttribute('aria-label')).toBe('匯出設定');
    expect(panel().getAttribute('aria-busy')).toBe('true');
    expect(panel().getAttribute('tabindex')).toBe('-1');
  });

  it('載入完：role="dialog"、aria-label 還在，tabindex 和 aria-busy 拿掉（使用端原本沒寫 tabindex）', async () => {
    await openPanel();
    fixture.componentInstance.loading = false;
    fixture.detectChanges();
    await wait(30);
    expect(document.querySelector('[data-testid="panel-apply"]')).withContext('內容回來').not.toBeNull();
    expect(panel().getAttribute('role')).withContext('使用端的 role 不被刪').toBe('dialog');
    expect(panel().getAttribute('aria-label')).toBe('匯出設定');
    expect(panel().hasAttribute('tabindex')).withContext('tabindex 還原成原本的沒有').toBeFalse();
    expect(panel().hasAttribute('aria-busy')).toBeFalse();
  });

  it('有人設了 ariaLabel：載入中念「{ariaLabel}，載入中」，載入完 aria-label 還原成外框原本寫的', async () => {
    await openPanel('匯出');
    expect(panel().getAttribute('aria-label')).toBe('匯出，載入中');
    fixture.componentInstance.loading = false;
    fixture.detectChanges();
    await wait(30);
    expect(panel().getAttribute('aria-label')).withContext('還原成使用端寫的').toBe('匯出設定');
  });
});
