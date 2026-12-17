import { Component } from '@angular/core';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionMenuComponent } from '../action-menu/action-menu.component';
import { MenuItemComponent } from './menu-item.component';
import { TOOLTIP_TAP_HIDE_MS, TooltipDirective } from '../../directives/tooltip/tooltip.directive';

/**
 * 選單選項的停用原因（disabledReason，2026-12-16）：
 * - 停用而且有原因：滑過、用鍵盤移到時在選項右側顯示提示框（右邊放不下換左側，2026-12-16 使用者同意），觸控點一下顯示。
 * - 滑鼠點開選單、焦點被自動放到停用的第一項：不顯示，滑過才顯示。
 * - aria-describedby 依序是說明、原因、補充說明；停用而且有原因時不顯示補充說明面板。
 * - 選單關掉時提示框一起移除。
 * 真的滑鼠、鍵盤、WebKit 由 scripts/check-disabled-reason.mjs 在範例網站上量。
 */

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** 提示框 300ms 才出現 */
const SHOW_MS = 320;

@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="anchor" style="position: fixed; top: 40px; left: 40px; width: 10px; height: 10px">
      @if (open) {
        <app-action-menu ariaLabel="匯入" [autoFocusFirst]="autoFocus" (closeMenu)="open = false">
          <app-menu-item data-testid="a" label="項目 A" [disabled]="disabledA" [disabledReason]="reasonA"
            [description]="descA" [details]="detailsA" (itemClick)="clicksA = clicksA + 1"></app-menu-item>
          <app-menu-item data-testid="b" label="項目 B" (itemClick)="clicksB = clicksB + 1"></app-menu-item>
          <app-menu-item data-testid="c" label="項目 C" [disabled]="true" [disabledReason]="'第三項的原因'"></app-menu-item>
        </app-action-menu>
      }
    </div>
    <div role="group" aria-label="外面" style="position: fixed; top: 300px; left: 40px">
      <app-menu-item data-testid="outside" label="選單外" [disabled]="true" [disabledReason]="'選單外的原因'"></app-menu-item>
    </div>
  `,
})
class HostComponent {
  open = true;
  autoFocus = false;
  disabledA = true;
  reasonA = '請先完成上一步';
  descA = '';
  detailsA: string[] | null = null;
  clicksA = 0;
  clicksB = 0;
}

describe('MenuItemComponent — disabledReason（停用原因）', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  async function create(setup?: (h: HostComponent) => void): Promise<void> {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    setup?.(host);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await nextFrame();
    fixture.detectChanges();
    await Promise.all(document.getAnimations().map((a) => a.finished));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    (fixture?.nativeElement as HTMLElement | undefined)?.remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  const item = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid="${id}"] button`)!;
  const portal = () => document.querySelector<HTMLElement>('app-tooltip-portal');
  const pointerLast = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  const key = (el: Element, k: string) => {
    const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    fixture.detectChanges();
    return ev;
  };

  it('M1 滑過停用選項：右側顯示原因；滑到別項就關', async () => {
    await create();
    item('a').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    const p = portal();
    expect(p?.textContent?.trim()).toBe('請先完成上一步');
    expect(p!.classList.contains('tooltip-portal--right')).toBeTrue();
    expect(p!.getBoundingClientRect().left).toBeGreaterThanOrEqual(item('a').getBoundingClientRect().right);
    item('a').dispatchEvent(new MouseEvent('mouseleave'));
    await nextFrame();
    expect(portal()).toBeNull();
  });

  it('M2 用方向鍵移到停用選項：顯示；再移走就關', async () => {
    await create();
    item('b').focus();
    key(item('b'), 'ArrowDown'); // 到 C（停用、有原因）
    expect(document.activeElement).toBe(item('c'));
    await wait(SHOW_MS);
    expect(portal()?.textContent?.trim()).toBe('第三項的原因');
    key(item('c'), 'ArrowUp');
    await nextFrame();
    expect(portal()).toBeNull();
  });

  it('M3 滑鼠點開選單、焦點自動放到停用的第一項：不顯示，滑過才顯示', async () => {
    pointerLast();
    await create((h) => (h.autoFocus = true));
    await nextFrame();
    expect(document.activeElement).toBe(item('a'));
    await wait(SHOW_MS);
    expect(portal()).toBeNull();
    item('a').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    expect(portal()).not.toBeNull();
  });

  it('M4 停用選項上按 Enter、Space：不送 itemClick、選單不關、document 收不到', async () => {
    await create();
    let docKeys = 0;
    const onDoc = () => docKeys++;
    document.addEventListener('keydown', onDoc);
    item('a').focus();
    key(item('a'), 'Enter');
    key(item('a'), ' ');
    document.removeEventListener('keydown', onDoc);
    fixture.detectChanges();
    expect(host.clicksA).toBe(0);
    expect(host.open).toBeTrue();
    expect(docKeys).toBe(0);
  });

  it('M5 aria-describedby 依序是說明、原因；原因不算進名稱', async () => {
    await create((h) => (h.descA = '一行說明'));
    const ids = item('a').getAttribute('aria-describedby')!.split(' ');
    expect(ids.length).toBe(2);
    expect(document.getElementById(ids[0])!.textContent!.trim()).toBe('一行說明');
    expect(document.getElementById(ids[1])!.textContent!.trim()).toBe('請先完成上一步');
    expect(document.getElementById(ids[1])!.getAttribute('aria-hidden')).toBe('true');
  });

  it('M5b 只停用、沒原因：describedby 不含原因，也不顯示提示框', async () => {
    await create((h) => (h.reasonA = ''));
    expect(item('a').hasAttribute('aria-describedby')).toBeFalse();
    item('a').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    expect(portal()).toBeNull();
  });

  it('M5c 有原因、沒停用：一般選項，點了會送 itemClick', async () => {
    await create((h) => (h.disabledA = false));
    expect(item('a').hasAttribute('aria-describedby')).toBeFalse();
    // 報讀用的原因文字也不放
    expect(item('a').closest('app-menu-item')!.querySelector('.mi__sr')).toBeNull();
    item('a').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    expect(portal()).toBeNull();
    item('a').click();
    expect(host.clicksA).toBe(1);
  });

  it('M6 提示框開著按 Esc：選單關掉，提示框一起移除', async () => {
    await create();
    item('b').focus();
    key(item('b'), 'ArrowDown');
    await wait(SHOW_MS);
    expect(portal()).not.toBeNull();
    key(item('c'), 'Escape');
    await nextFrame();
    fixture.detectChanges();
    await Promise.all(document.getAnimations().map((a) => a.finished));
    fixture.detectChanges();
    expect(portal()).toBeNull();
  });

  it('M7 選單關掉（選了別項）：提示框一起移除', async () => {
    await create();
    item('a').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    expect(portal()).not.toBeNull();
    host.open = false;
    fixture.detectChanges();
    await Promise.all(document.getAnimations().map((a) => a.finished));
    expect(portal()).toBeNull();
  });

  it('M8 停用＋原因＋details：不顯示補充說明面板、不念條列；改成啟用後恢復', async () => {
    await create((h) => (h.detailsA = ['第一條', '第二條']));
    item('a').dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(document.querySelector('.am-details')).toBeNull();
    expect(item('a').getAttribute('aria-describedby')!.split(' ').length).toBe(1);
    item('a').dispatchEvent(new MouseEvent('mouseleave'));
    host.disabledA = false;
    fixture.detectChanges();
    item('a').dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(document.querySelector('.am-details')).not.toBeNull();
  });

  it('M11 提示框開著時改成啟用：提示框關掉', async () => {
    await create();
    item('a').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    expect(portal()).not.toBeNull();
    host.disabledA = false;
    fixture.detectChanges();
    await nextFrame();
    expect(portal()).toBeNull();
  });

  it('M12 選單外的停用選項也顯示原因', async () => {
    await create();
    item('outside').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    expect(portal()?.textContent?.trim()).toBe('選單外的原因');
  });

  it('M13 觸控點一下停用選項：立刻顯示，選單不關，4 秒後自動關', async () => {
    await create();
    jasmine.clock().install();
    try {
      item('a').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
      item('a').dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', bubbles: true }));
      item('a').click();
      fixture.detectChanges();
      expect(portal()).not.toBeNull();
      expect(host.open).toBeTrue();
      expect(host.clicksA).toBe(0);
      jasmine.clock().tick(TOOLTIP_TAP_HIDE_MS);
      expect(portal()).toBeNull();
    } finally {
      jasmine.clock().uninstall();
    }
  });

  // ── 2026-12-16 審查：選單裡滑鼠與鍵盤混用，同一時間只留一個原因 ──
  const portals = () => Array.from(document.querySelectorAll<HTMLElement>('app-tooltip-portal')).map((n) => n.textContent!.trim());

  it('M14 滑鼠停在停用的 C、用方向鍵在可以用的選項間移動：C 的原因收掉', async () => {
    await create((h) => (h.disabledA = false));
    item('c').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    expect(portals()).toEqual(['第三項的原因']);
    item('a').focus();
    key(item('a'), 'ArrowDown'); // 到 B
    expect(document.activeElement).toBe(item('b'));
    await wait(SHOW_MS);
    expect(portals()).toEqual([]);
  });

  it('M15 滑鼠停在停用的 C、用方向鍵移到另一個停用的 A：只留 A 的原因', async () => {
    await create();
    item('c').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    item('b').focus();
    key(item('b'), 'ArrowUp'); // 到 A
    expect(document.activeElement).toBe(item('a'));
    await wait(SHOW_MS);
    expect(portals()).toEqual(['請先完成上一步']);
  });

  it('M16 鍵盤停在停用的 A、滑鼠移到停用的 C：只留 C 的原因', async () => {
    await create();
    item('b').focus();
    key(item('b'), 'ArrowUp'); // 到 A
    await wait(SHOW_MS);
    expect(portals()).toEqual(['請先完成上一步']);
    item('c').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    expect(portals()).toEqual(['第三項的原因']);
  });

  it('M17 滑鼠停在停用的 C、用方向鍵移到有補充說明的 A：C 的原因收掉，不跟補充說明面板疊在同一側', async () => {
    await create((h) => { h.disabledA = false; h.detailsA = ['第一條說明']; });
    item('c').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(SHOW_MS);
    expect(portals()).toEqual(['第三項的原因']);
    item('b').focus();
    key(item('b'), 'ArrowUp'); // 到 A
    await wait(SHOW_MS);
    fixture.detectChanges();
    expect(portals()).toEqual([]);
  });

  it('M18 焦點（鍵盤）在選項上時才變成停用＋原因：不用移走再回來，接著顯示原因', async () => {
    await create((h) => (h.disabledA = false));
    item('b').focus();
    key(item('b'), 'ArrowUp'); // 到 A（還可以用）
    await wait(SHOW_MS);
    expect(portals()).toEqual([]);
    host.disabledA = true;
    fixture.detectChanges();
    await wait(SHOW_MS);
    expect(portals()).toEqual(['請先完成上一步']);
  });

  it('M19 窄畫面左右都放不下時改放選項下方、再不行放上方：選項把這兩個方向交給提示框（2026-12-16 使用者選 A）', async () => {
    await create();
    const dirs = fixture.debugElement.queryAll(By.directive(TooltipDirective)).map((d) => d.injector.get(TooltipDirective));
    expect(dirs.length).toBeGreaterThan(0);
    for (const d of dirs) {
      expect(d.appTooltipDirection).toBe('right');
      expect(d.appTooltipFallbackPlacements).toEqual(['bottom', 'top']);
    }
  });

  // ── 2026-12-17 第 2 輪審查 ──
  it('M20 滑到停用的 C、300ms 內用方向鍵移到 B：排著的原因取消，之後也不跳出來', async () => {
    await create((h) => (h.disabledA = false));
    item('a').focus();
    item('c').dispatchEvent(new MouseEvent('mouseenter'));
    await wait(50);
    key(item('a'), 'ArrowDown'); // 到 B
    expect(document.activeElement).toBe(item('b'));
    await wait(SHOW_MS);
    expect(portals()).toEqual([]);
  });

  it('M21 滑鼠停在選項上時才變成停用＋原因：接著顯示原因；手指點過的不自己跳出來（使用者選甲）', async () => {
    await create((h) => (h.disabledA = false));
    // 按在選單外會關選單：最後的指標改用滑鼠真的移動兩下來設
    for (const [x, y] of [[300, 300], [310, 310]]) {
      document.body.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: x, clientY: y, bubbles: true }));
    }
    const real = item('a').matches.bind(item('a'));
    spyOn(item('a'), 'matches').and.callFake((sel: string) => sel === ':hover' || real(sel));
    host.disabledA = true;
    fixture.detectChanges();
    await wait(SHOW_MS);
    expect(portals()).toEqual(['請先完成上一步']);
    item('a').dispatchEvent(new MouseEvent('mouseleave'));
    await nextFrame();
    expect(portals()).toEqual([]);
    host.disabledA = false;
    fixture.detectChanges();
    // 手指點在這一項上（點在選單裡，選單不關）
    item('a').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    host.disabledA = true;
    fixture.detectChanges();
    await wait(SHOW_MS);
    expect(portals()).toEqual([]);
  });
});
