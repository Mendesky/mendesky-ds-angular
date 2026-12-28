import { Component, Injector, NgZone, afterNextRender } from '@angular/core';
import { provideAnimations } from '@angular/platform-browser/animations';
import { ApplicationRef } from '@angular/core';
import { TestBed, ComponentFixture, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TooltipDirective } from './tooltip.directive';

@Component({
  standalone: true,
  imports: [TooltipDirective],
  template: `
    <span class="host"
          style="display:inline-block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap"
          [style.width.px]="width"
          [appTooltip]="text"
          [appTooltipOnlyWhenTruncated]="onlyWhenTruncated">{{ text }}</span>
  `,
})
class HostComponent {
  text = '一段會被截斷的很長很長很長很長很長很長的文字';
  width = 60;
  onlyWhenTruncated = true;
}

describe('TooltipDirective — appTooltipOnlyWhenTruncated', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(HostComponent);
    document.body.appendChild(fixture.nativeElement);
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  function host(): HTMLElement {
    return fixture.nativeElement.querySelector('.host') as HTMLElement;
  }

  function portalShown(): boolean {
    return document.querySelector('app-tooltip-portal') !== null;
  }

  it('被截斷時 hover 顯示 tooltip', fakeAsync(() => {
    fixture.detectChanges();
    host().dispatchEvent(new Event('mouseenter'));
    tick(300);

    expect(portalShown()).toBeTrue();
    host().dispatchEvent(new Event('mouseleave'));
  }));

  it('沒被截斷時 hover 不顯示 tooltip（螢幕上已看得到全文，再講一次是噪音）', fakeAsync(() => {
    fixture.componentInstance.width = 2000;
    fixture.detectChanges();
    host().dispatchEvent(new Event('mouseenter'));
    tick(300);

    expect(portalShown()).toBeFalse();
  }));

  it('預設（未開啟此選項）不論是否截斷都顯示，既有用法行為不變', fakeAsync(() => {
    fixture.componentInstance.width = 2000;
    fixture.componentInstance.onlyWhenTruncated = false;
    fixture.detectChanges();
    host().dispatchEvent(new Event('mouseenter'));
    tick(300);

    expect(portalShown()).toBeTrue();
    host().dispatchEvent(new Event('mouseleave'));
  }));
});

// ── 2026-10-13：appTooltipWrap（長文字換行）──────────────────────────────────

@Component({
  standalone: true,
  imports: [TooltipDirective],
  template: `<span class="host" [appTooltip]="text" [appTooltipWrap]="wrap">檔名</span>`,
})
class WrapHostComponent {
  /** 沒有空白的長檔名（約 90 字），最容易把 tooltip 撐寬 */
  text = 'Bank_Statement_2024Q1_TWD_USD_FixedDeposit_Reconciliation_final_v3_with_bank_seal_scan.pdf';
  wrap = true;
}

describe('TooltipDirective — appTooltipWrap', () => {
  let fixture: ComponentFixture<WrapHostComponent>;

  beforeEach(async () => {
    // tooltip 只在觸控裝置隱藏。Karma 跑在有滑鼠的桌機 Chrome，量得到尺寸；
    // 如果哪天量到 0，先確認測試環境是不是被當成觸控裝置。
    expect(matchMedia('(hover: none) and (pointer: coarse)').matches)
      .withContext('測試環境被當成觸控裝置，tooltip 會被藏起來、量不到尺寸')
      .toBeFalse();

    await TestBed.configureTestingModule({ imports: [WrapHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(WrapHostComponent);
    document.body.appendChild(fixture.nativeElement);
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  function openAndMeasure(): DOMRect {
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.host') as HTMLElement).dispatchEvent(new Event('mouseenter'));
    tick(300);
    TestBed.inject(ApplicationRef).tick();
    const textEl = document.querySelector('app-tooltip-portal .tooltip__text') as HTMLElement;
    expect(textEl).withContext('tooltip 沒有出現').not.toBeNull();
    return textEl.getBoundingClientRect();
  }

  it('開啟時文字最寬 520px，沒有空白的長檔名也會換行', fakeAsync(() => {
    const rect = openAndMeasure();
    expect(rect.width).withContext('寬度是 0＝tooltip 被隱藏，測試沒有量到東西').toBeGreaterThan(0);
    expect(rect.width).toBeLessThanOrEqual(520.5);
    expect(document.querySelector('.tooltip__text--wrap')).not.toBeNull();
  }));

  it('預設不開啟：不加換行樣式，既有用法的寬度不變', fakeAsync(() => {
    fixture.componentInstance.wrap = false;
    const rect = openAndMeasure();
    expect(document.querySelector('.tooltip__text--wrap')).toBeNull();
    expect(rect.width).toBeGreaterThan(520);
  }));
});

@Component({
  standalone: true,
  imports: [TooltipDirective],
  template: `<button class="host" type="button" [appTooltip]="text">列印</button>`,
})
class LiveTextHostComponent {
  text = '列印';
}

/**
 * 第一輪審查：tooltip 打開時換字（例：列印鈕按下去後 tooltip 從「列印」換成「產生 PDF 中…」），
 * 畫面上那個 tooltip 要跟著換；原本只在打開那一刻讀一次文字。
 */
describe('TooltipDirective — 打開時換字', () => {
  let fixture: ComponentFixture<LiveTextHostComponent>;
  const portalText = () => document.querySelector('app-tooltip-portal .tooltip__text')?.textContent?.trim() ?? null;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LiveTextHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(LiveTextHostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  function open(): void {
    (fixture.nativeElement.querySelector('.host') as HTMLElement).dispatchEvent(new Event('mouseenter'));
    tick(300);
    TestBed.inject(ApplicationRef).tick();
  }

  it('打開中換字：畫面上的 tooltip 跟著換', fakeAsync(() => {
    open();
    expect(portalText()).toBe('列印');
    fixture.componentInstance.text = '產生 PDF 中…';
    fixture.detectChanges();
    expect(portalText()).toBe('產生 PDF 中…');
    (fixture.nativeElement.querySelector('.host') as HTMLElement).dispatchEvent(new Event('mouseleave'));
  }));

  // 第二輪審查 nit：換成比較長的字後要重新對齊，否則 tooltip 偏一邊、不在按鈕正上方
  it('打開中換成比較長的字：tooltip 重新對齊，仍在按鈕正上方', fakeAsync(() => {
    const hostEl = fixture.nativeElement.querySelector('.host') as HTMLElement;
    hostEl.style.marginLeft = '300px';
    open();
    // 先讓打開時排的那一次定位（下一個畫格）跑完，才換字；否則那次定位會順便把換字後的位置算好，測不出問題
    tick(50);
    fixture.componentInstance.text = '產生 PDF 中，請稍候，檔案比較大時會久一點';
    fixture.detectChanges();
    const portal = document.querySelector('app-tooltip-portal') as HTMLElement;
    const p = portal.getBoundingClientRect();
    const h = hostEl.getBoundingClientRect();
    expect(Math.abs((p.left + p.width / 2) - (h.left + h.width / 2))).toBeLessThanOrEqual(1);
    hostEl.dispatchEvent(new Event('mouseleave'));
  }));

  it('打開中文字變成空字串：tooltip 關掉', fakeAsync(() => {
    open();
    fixture.componentInstance.text = '';
    fixture.detectChanges();
    tick(300);
    expect(document.querySelector('app-tooltip-portal')).toBeNull();
  }));
});

@Component({
  standalone: true,
  imports: [TooltipDirective],
  template: `<button class="host" type="button" [appTooltip]="'說明'" [appTooltipFocusTrigger]="trigger">按鈕</button>`,
})
class FocusHostComponent {
  trigger: 'any' | 'keyboard' = 'any';
}

describe('TooltipDirective — appTooltipFocusTrigger', () => {
  let fixture: ComponentFixture<FocusHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FocusHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(FocusHostComponent);
    document.body.appendChild(fixture.nativeElement);
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  const host = () => fixture.nativeElement.querySelector('.host') as HTMLButtonElement;
  const shown = () => document.querySelector('app-tooltip-portal') !== null;
  const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  const keyboard = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));

  it('預設 any：最後一次操作是滑鼠，拿到焦點照樣顯示（原本的行為不變）', fakeAsync(() => {
    fixture.detectChanges();
    pointer();
    host().focus();
    tick(300);
    expect(shown()).toBeTrue();
    host().blur();
    tick();
  }));

  it('keyboard：最後一次操作是滑鼠，拿到焦點不顯示', fakeAsync(() => {
    fixture.componentInstance.trigger = 'keyboard';
    fixture.detectChanges();
    pointer();
    host().focus();
    tick(300);
    expect(shown()).toBeFalse();
    host().blur();
  }));

  it('keyboard：最後一次操作是鍵盤，拿到焦點顯示', fakeAsync(() => {
    fixture.componentInstance.trigger = 'keyboard';
    fixture.detectChanges();
    keyboard();
    host().focus();
    tick(300);
    expect(shown()).toBeTrue();
    host().blur();
    tick();
  }));

  it('keyboard：滑過照常顯示', fakeAsync(() => {
    fixture.componentInstance.trigger = 'keyboard';
    fixture.detectChanges();
    pointer();
    host().dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(shown()).toBeTrue();
    host().dispatchEvent(new MouseEvent('mouseleave'));
    tick();
  }));
});

describe('TooltipDirective — 觸控點一下（appTooltipShowOnTap）', () => {
  let fixture: ComponentFixture<FocusHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FocusHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(FocusHostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  it('預設不開：一般提示框在觸控點一下不顯示（觸控裝置照舊藏起來）', fakeAsync(() => {
    const host = fixture.nativeElement.querySelector('.host') as HTMLButtonElement;
    host.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    host.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', bubbles: true }));
    expect(document.querySelector('app-tooltip-portal')).toBeNull();
    tick(300);
  }));
});

/**
 * 2026-12-16 審查（ds-angular#113）補的行為：
 * - 字是空的：host 的事件不回到 Angular（不跑變更偵測）
 * - 字從空的變成有字時，滑鼠或焦點已經在 host 上：接著顯示
 * - appTooltipExclusive：同一時間只留一個、焦點移走就關
 * - appTooltipShowOnTap：觸控裝置上用滑過、鍵盤打開的也看得到（觸控標記）；觸控筆算點一下；
 *   Safari 點一下清掉焦點時不關；配 appTooltipOnlyWhenTruncated 時沒截斷不顯示
 * - appTooltipEscapeStops：第一次 Esc 只關提示框，不往外傳
 * - 鍵盤焦點還在時，滑鼠移開不關
 * 2026-12-17 第 2 輪審查：
 * - 字剛出現就接著顯示改成 opt-in（appTooltipShowWhenTextAppears），一般提示框維持這支之前的行為
 * - 字剛出現時手指點過：照點一下（4 秒、點別處關）；焦點與滑鼠都在：照焦點（滑鼠移開不關）
 * - appTooltipExclusive：排著要開的 300ms 內焦點移到別處就取消
 */
@Component({
  standalone: true,
  imports: [TooltipDirective],
  template: `
    <button class="h1" type="button" [appTooltip]="text1" appTooltipFocusTrigger="keyboard"
      [appTooltipShowOnTap]="tap" [appTooltipExclusive]="excl" [appTooltipEscapeStops]="esc"
      [appTooltipOnlyWhenTruncated]="trunc" [appTooltipShowWhenTextAppears]="appear">一</button>
    <button class="h2" type="button" [appTooltip]="'第二'" appTooltipFocusTrigger="keyboard" [appTooltipExclusive]="excl">二</button>
    <button class="plain" type="button">其他</button>
    <button class="g" type="button" [appTooltip]="text2">一般</button>
  `,
})
class OptHostComponent {
  text1 = '第一';
  text2 = '一般提示';
  appear = true;
  tap = true;
  excl = true;
  esc = true;
  trunc = false;
}

describe('TooltipDirective — 停用原因用的選項（2026-12-16 審查）', () => {
  let fixture: ComponentFixture<OptHostComponent>;
  let host: OptHostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [OptHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(OptHostComponent);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  const el = (c: string) => fixture.nativeElement.querySelector(`.${c}`) as HTMLButtonElement;
  const portals = () => Array.from(document.querySelectorAll('app-tooltip-portal')) as HTMLElement[];
  const set = (patch: Partial<OptHostComponent>) => {
    Object.assign(host, patch);
    fixture.detectChanges();
  };
  const keyboard = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
  const pointer = (type = 'mouse') => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: type, bubbles: true }));
  const tapOn = (target: Element, type = 'touch') => {
    target.dispatchEvent(new PointerEvent('pointerdown', { pointerType: type, bubbles: true }));
    target.dispatchEvent(new PointerEvent('pointerup', { pointerType: type, bubbles: true }));
  };
  const fire = (target: Element) => {
    target.dispatchEvent(new MouseEvent('mouseenter'));
    target.dispatchEvent(new MouseEvent('mouseleave'));
    target.dispatchEvent(new FocusEvent('focus'));
    target.dispatchEvent(new FocusEvent('blur'));
    target.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', bubbles: true }));
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  };

  it('字是空的：滑過、焦點、點一下、按鍵都不回到 Angular（不跑變更偵測）；有字時才回去（對照）', fakeAsync(() => {
    const zone = TestBed.inject(NgZone);
    let unstable = 0;
    const sub = zone.onUnstable.subscribe(() => unstable++);
    // fixture.detectChanges 自己也會進 zone，先改好字再歸零
    set({ text1: '' });
    unstable = 0;
    fire(el('h1'));
    expect(unstable).toBe(0);
    set({ text1: '第一' });
    unstable = 0;
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    expect(unstable).toBeGreaterThan(0);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick(300);
    sub.unsubscribe();
  }));

  it('字從空的變成有字時焦點（鍵盤）已經在 host 上：接著顯示', fakeAsync(() => {
    set({ text1: '' });
    keyboard();
    el('h1').focus();
    tick(300);
    expect(portals().length).toBe(0);
    set({ text1: '第一' });
    tick(300);
    expect(portals().map((n) => n.textContent!.trim())).toEqual(['第一']);
    el('h1').blur();
    tick();
  }));

  it('字從空的變成有字時滑鼠已經在 host 上：接著顯示；滑鼠、焦點都不在就不顯示（對照）', fakeAsync(() => {
    pointer('mouse');
    set({ text1: '' });
    set({ text1: '第一' });
    tick(300);
    expect(portals().length).toBe(0);
    set({ text1: '' });
    spyOn(el('h1'), 'matches').and.callFake((sel: string) => sel === ':hover');
    set({ text1: '第一' });
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
  }));

  it('一般提示框（沒開 appTooltipShowWhenTextAppears）：字從空的變成有字時焦點、滑鼠在上面都不顯示（跟這支之前一樣）', fakeAsync(() => {
    set({ text2: '' });
    pointer('mouse');
    el('g').focus();
    set({ text2: '一般提示' });
    tick(300);
    expect(portals().length).toBe(0);
    keyboard();
    set({ text2: '' });
    set({ text2: '一般提示' });
    tick(300);
    expect(portals().length).toBe(0);
    set({ text2: '' });
    spyOn(el('g'), 'matches').and.callFake((sel: string) => sel === ':hover');
    set({ text2: '一般提示' });
    tick(300);
    expect(portals().length).toBe(0);
    el('g').blur();
    tick();
  }));

  it('開了 appTooltipShowWhenTextAppears 的關掉（對照）：字剛出現時焦點在上面也不顯示', fakeAsync(() => {
    set({ appear: false, text1: '' });
    keyboard();
    el('h1').focus();
    set({ text1: '第一' });
    tick(300);
    expect(portals().length).toBe(0);
    el('h1').blur();
    tick();
  }));

  it('字剛出現時焦點是滑鼠操作後放上來的（焦點只認鍵盤）：滑鼠不在就不顯示；滑鼠也在就照滑過，移開就關', fakeAsync(() => {
    set({ text1: '' });
    pointer('mouse');
    el('h1').focus();
    set({ text1: '第一' });
    tick(300);
    expect(portals().length).toBe(0);
    set({ text1: '' });
    spyOn(el('h1'), 'matches').and.callFake((sel: string) => sel === ':hover');
    set({ text1: '第一' });
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(portals().length).toBe(0);
    el('h1').blur();
    tick();
  }));

  it('手指點過、之後改用鍵盤移到 host 才出現字：照焦點的規則（等 300ms、失焦才關），不當成點一下', fakeAsync(() => {
    set({ text1: '' });
    pointer('touch');
    keyboard();
    el('h1').focus();
    set({ text1: '第一' });
    expect(portals().length).toBe(0);
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').blur();
    tick();
    expect(portals().length).toBe(0);
  }));

  it('手指點過、之後滑鼠（觸控板）真的動了，字剛出現時滑鼠在上面：照滑過（等 300ms、移開就關），不當成點一下', fakeAsync(() => {
    set({ text1: '' });
    pointer('touch');
    document.body.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: 10, clientY: 10, bubbles: true }));
    document.body.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: 20, clientY: 20, bubbles: true }));
    spyOn(el('h1'), 'matches').and.callFake((sel: string) => sel === ':hover');
    set({ text1: '第一' });
    expect(portals().length).toBe(0);
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(portals().length).toBe(0);
  }));

  it('字剛出現時滑鼠、鍵盤焦點都在 host 上：照焦點的規則，滑鼠移開不關，失焦才關', fakeAsync(() => {
    set({ text1: '' });
    pointer('mouse');
    keyboard();
    el('h1').focus();
    spyOn(el('h1'), 'matches').and.callFake((sel: string) => sel === ':hover');
    set({ text1: '第一' });
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(portals().length).toBe(1);
    el('h1').blur();
    tick();
    expect(portals().length).toBe(0);
  }));

  // ── 2026-12-17 第 3 輪：字剛出現時看「焦點當初怎麼來的」與「最後的指標是不是滑鼠」，不看最後一次操作（使用者選甲） ──
  const realMove = (x: number, y: number) =>
    document.body.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: x, clientY: y, bubbles: true }));
  const stickyHover = (target: HTMLElement) => {
    const real = target.matches.bind(target);
    return spyOn(target, 'matches').and.callFake((sel: string) => sel === ':hover' || real(sel));
  };

  it('手指、觸控筆點過之後才出現字（:hover 黏著）：不自己跳出來；中間按了鍵、程式把焦點移到別處也一樣；再點一下才顯示', fakeAsync(() => {
    stickyHover(el('h1'));
    const interject: Record<string, () => void> = {
      '沒有': () => undefined,
      '按了鍵（iPad 外接鍵盤）': () => keyboard(),
      '程式把焦點移到別處、打字': () => { el('plain').focus(); keyboard(); },
    };
    for (const type of ['touch', 'pen']) {
      for (const [name, act] of Object.entries(interject)) {
        set({ text1: '' });
        tapOn(el('h1'), type);
        act();
        set({ text1: '第一' });
        tick(300);
        expect(portals().length).withContext(`${type}／${name}`).toBe(0);
        el('plain').blur();
      }
    }
    tapOn(el('h1'));
    expect(portals().length).toBe(1);
    tick(4000);
    expect(portals().length).toBe(0);
  }));

  it('手指點別處、程式把焦點放到 host 上之後才出現字：不自己跳出來（焦點不是鍵盤移來的）', fakeAsync(() => {
    set({ text1: '' });
    tapOn(el('plain'));
    el('h1').focus();
    set({ text1: '第一' });
    tick(300);
    expect(portals().length).toBe(0);
    el('h1').blur();
    tick();
  }));

  it('用 Tab 移到 host、之後滑鼠在別處動了一下才出現字：照焦點顯示（焦點怎麼來的不變）', fakeAsync(() => {
    set({ text1: '' });
    keyboard();
    el('h1').focus();
    realMove(500, 500);
    realMove(510, 510);
    set({ text1: '第一' });
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').blur();
    tick();
    expect(portals().length).toBe(0);
  }));

  it('用 Tab 移到 host、再把滑鼠移上去才出現字：照焦點，滑鼠移開不關，失焦才關', fakeAsync(() => {
    set({ text1: '' });
    keyboard();
    el('h1').focus();
    realMove(500, 500);
    realMove(20, 20);
    stickyHover(el('h1'));
    set({ text1: '第一' });
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(portals().length).toBe(1);
    el('h1').blur();
    tick();
    expect(portals().length).toBe(0);
  }));

  it('字是空的時候失焦，焦點的記錄照樣清掉：之後滑鼠點上來、才出現字的，滑鼠移開就關', fakeAsync(() => {
    keyboard();
    el('h1').focus();
    tick(300);
    expect(portals().length).toBe(1);
    set({ text1: '' });
    tick();
    expect(portals().length).toBe(0);
    keyboard();
    el('h1').blur();
    pointer('mouse');
    el('h1').focus();
    stickyHover(el('h1'));
    set({ text1: '第一' });
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(portals().length).toBe(0);
    el('h1').blur();
    tick();
  }));

  it('appTooltipExclusive：排著要開的 300ms 內程式移焦點（不是鍵盤）：不取消，滑鼠停著照常顯示', fakeAsync(() => {
    pointer('mouse');
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(100);
    el('plain').focus();
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    el('plain').blur();
    tick();
  }));

  it('appTooltipExclusive：排著要開時字變成空的：取消，焦點的監聽一起拿掉', fakeAsync(() => {
    let live = 0;
    const add = document.addEventListener.bind(document);
    const remove = document.removeEventListener.bind(document);
    spyOn(document, 'addEventListener').and.callFake(((t: string, l: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) => {
      if (t === 'focusin') live++;
      add(t, l, o);
    }) as typeof document.addEventListener);
    spyOn(document, 'removeEventListener').and.callFake(((t: string, l: EventListenerOrEventListenerObject, o?: boolean | EventListenerOptions) => {
      if (t === 'focusin') live--;
      remove(t, l, o);
    }) as typeof document.removeEventListener);
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(100);
    expect(live).toBe(1);
    set({ text1: '' });
    expect(live).toBe(0);
    tick(300);
    expect(portals().length).toBe(0);
    expect(live).toBe(0);
  }));

  it('appTooltipExclusive：滑過排著要開的 300ms 內焦點移到別處，取消，不會之後才跳出來；沒開這個時照舊顯示（對照）', fakeAsync(() => {
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(100);
    keyboard();
    el('plain').focus();
    tick(300);
    expect(portals().length).toBe(0);
    el('plain').blur();
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    set({ excl: false });
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(100);
    el('plain').focus();
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    el('plain').blur();
    tick();
  }));

  it('appTooltipExclusive：焦點的監聽只加一個（排著時加、打開時不再加），沒打開就取消時也拿掉', fakeAsync(() => {
    let added = 0;
    let removed = 0;
    const add = document.addEventListener.bind(document);
    const remove = document.removeEventListener.bind(document);
    spyOn(document, 'addEventListener').and.callFake(((t: string, l: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) => {
      if (t === 'focusin') added++;
      add(t, l, o);
    }) as typeof document.addEventListener);
    spyOn(document, 'removeEventListener').and.callFake(((t: string, l: EventListenerOrEventListenerObject, o?: boolean | EventListenerOptions) => {
      if (t === 'focusin') removed++;
      remove(t, l, o);
    }) as typeof document.removeEventListener);
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(portals().length).toBe(1);
    expect(added).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(removed).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(100);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick(300);
    expect(portals().length).toBe(0);
    expect(added).toBe(2);
    expect(removed).toBe(2);
  }));

  it('appTooltipExclusive：另一個打開時先關掉這一個，畫面上只留一個', fakeAsync(() => {
    keyboard();
    el('h1').focus();
    tick(300);
    expect(portals().length).toBe(1);
    el('h2').dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(portals().map((n) => n.textContent!.trim())).toEqual(['第二']);
    el('h2').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
  }));

  it('appTooltipExclusive：滑過打開後，焦點移到別的元素就關；沒開這個時照舊留著（對照）', fakeAsync(() => {
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(portals().length).toBe(1);
    keyboard();
    el('plain').focus();
    tick();
    expect(portals().length).toBe(0);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    el('plain').blur();
    set({ excl: false });
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    el('plain').focus();
    tick();
    expect(portals().length).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
  }));

  it('appTooltipShowOnTap：滑過、鍵盤打開的也加觸控標記（iPad 接觸控板、鍵盤看得到）；沒開就不加（對照）', fakeAsync(() => {
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(portals()[0].classList.contains('tooltip-portal--touch')).toBeTrue();
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    keyboard();
    el('h1').focus();
    tick(300);
    expect(portals()[0].classList.contains('tooltip-portal--touch')).toBeTrue();
    el('h1').blur();
    tick();
    set({ tap: false });
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(portals()[0].classList.contains('tooltip-portal--touch')).toBeFalse();
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
  }));

  it('滑過排著要開的 300ms 內點一下：取消排著的那次；點開的被頁面層的 Esc 關掉後，不會自己再跳出來', fakeAsync(() => {
    set({ esc: false });
    pointer('mouse');
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    tick(100);
    tapOn(el('h1'));
    expect(portals().length).toBe(1);
    // 沒開 appTooltipEscapeStops：Esc 由定位服務在 document 上關提示框（不經過 directive 的關閉）
    el('h1').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    tick();
    expect(portals().length).toBe(0);
    tick(300);
    expect(portals().length).toBe(0);
    tick(4000);
  }));

  it('appTooltipShowOnTap：觸控筆點一下也立刻顯示', fakeAsync(() => {
    tapOn(el('h1'), 'pen');
    expect(portals().length).toBe(1);
    tapOn(el('plain'), 'pen');
    tick();
    expect(portals().length).toBe(0);
    tick(4000);
  }));

  it('點一下打開後 host 失焦（Safari 點按鈕會清掉原本的焦點）：不關；改用 Tab 移走照常關（對照）', fakeAsync(() => {
    pointer();
    el('h1').focus();
    tapOn(el('h1'));
    expect(portals().length).toBe(1);
    el('h1').blur();
    tick();
    expect(portals().length).toBe(1);
    el('h1').focus();
    keyboard();
    el('h1').blur();
    tick();
    expect(portals().length).toBe(0);
    tick(4000);
  }));

  it('appTooltipOnlyWhenTruncated 配點一下：沒被截斷，點了不顯示', fakeAsync(() => {
    set({ trunc: true });
    tapOn(el('h1'));
    expect(portals().length).toBe(0);
    tick(4000);
  }));

  it('appTooltipEscapeStops：第一次 Esc 只關提示框、不往外傳；第二次才往外傳；沒開時第一次就往外傳（對照）', fakeAsync(() => {
    let outer = 0;
    const onDoc = (e: KeyboardEvent) => { if (e.key === 'Escape') outer++; };
    document.addEventListener('keydown', onDoc);
    try {
      keyboard();
      el('h1').focus();
      tick(300);
      expect(portals().length).toBe(1);
      el('h1').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      tick();
      expect(portals().length).toBe(0);
      expect(outer).toBe(0);
      el('h1').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(outer).toBe(1);
      el('h1').blur();
      set({ esc: false });
      keyboard();
      el('h1').focus();
      tick(300);
      expect(portals().length).toBe(1);
      el('h1').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      tick();
      expect(outer).toBe(2);
      el('h1').blur();
      tick();
    } finally {
      document.removeEventListener('keydown', onDoc);
    }
  }));

  it('appTooltipEscapeStops：提示框建立了但看不到（捲出畫面被藏起來、觸控樣式藏起來）：Esc 不攔，照常往外傳（2026-12-23 第二批審查 G）', fakeAsync(() => {
    let outer = 0;
    const onDoc = (e: KeyboardEvent) => { if (e.key === 'Escape') outer++; };
    document.addEventListener('keydown', onDoc);
    try {
      keyboard();
      el('h1').focus();
      tick(300);
      expect(portals().length).toBe(1);
      portals()[0].style.display = 'none';
      el('h1').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      tick();
      expect(outer).withContext('看不到的提示框不吃掉 Esc').toBe(1);
      el('h1').blur();
      tick();
    } finally {
      document.removeEventListener('keydown', onDoc);
    }
  }));

  it('鍵盤焦點還在時，滑鼠經過再移開：不關（WCAG 1.4.13 持續）；失焦才關', fakeAsync(() => {
    keyboard();
    el('h1').focus();
    tick(300);
    expect(portals().length).toBe(1);
    el('h1').dispatchEvent(new MouseEvent('mouseenter'));
    el('h1').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(portals().length).toBe(1);
    el('h1').blur();
    tick();
    expect(portals().length).toBe(0);
  }));
});

@Component({
  standalone: true,
  imports: [TooltipDirective],
  template: `
    <span class="host"
          style="display:inline-block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap"
          [style.width.px]="width"
          [appTooltip]="text"
          [appTooltipOnlyWhenTruncated]="true"
          [appTooltipIsTruncated]="isTruncated">{{ shown }}</span>
  `,
})
class TruncatedByCallerHostComponent {
  text = '開頭的一段很長很長很長的名稱結尾';
  /** 畫面上的字：使用端自己裁過（例如裁中間），host 不會溢出 */
  shown = '開頭…結尾';
  width = 2000;
  isTruncated: (() => boolean) | null = () => true;
}

describe('TooltipDirective — appTooltipIsTruncated（使用端自己判斷有沒有被裁）', () => {
  let fixture: ComponentFixture<TruncatedByCallerHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TruncatedByCallerHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(TruncatedByCallerHostComponent);
    document.body.appendChild(fixture.nativeElement);
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  const host = (): HTMLElement => fixture.nativeElement.querySelector('.host') as HTMLElement;
  const dir = (): TooltipDirective =>
    fixture.debugElement.children[0].injector.get(TooltipDirective);
  const portal = (): HTMLElement | null => document.querySelector('app-tooltip-portal');
  const overflowsHost = (): boolean => host().scrollWidth > host().clientWidth + 1;

  it('有給判斷：host 沒溢出、判斷說有被裁 → 滑過顯示全名', fakeAsync(() => {
    fixture.detectChanges();
    expect(host().scrollWidth).toBeLessThanOrEqual(host().clientWidth);
    host().dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(portal()?.textContent?.trim()).toBe('開頭的一段很長很長很長的名稱結尾');
    host().dispatchEvent(new Event('mouseleave'));
    tick();
  }));

  it('有給判斷：host 溢出、判斷說沒被裁 → 不顯示（以判斷為準，不量 host）', fakeAsync(() => {
    fixture.componentInstance.width = 20;
    fixture.componentInstance.shown = '一段一定會溢出的很長很長很長的字';
    fixture.componentInstance.isTruncated = () => false;
    fixture.detectChanges();
    expect(host().scrollWidth).toBeGreaterThan(host().clientWidth + 1);
    host().dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(portal()).toBeNull();
  }));

  it('判斷在顯示當下才問：先說沒被裁、滑過前改成有被裁 → 顯示', fakeAsync(() => {
    let cut = false;
    fixture.componentInstance.isTruncated = () => cut;
    fixture.detectChanges();
    host().dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(portal()).toBeNull();
    host().dispatchEvent(new Event('mouseleave'));
    cut = true;
    host().dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(portal()).not.toBeNull();
    host().dispatchEvent(new Event('mouseleave'));
    tick();
  }));

  it('給 null（預設）：照原本量 host 有沒有溢出', fakeAsync(() => {
    fixture.componentInstance.isTruncated = null;
    fixture.detectChanges();
    host().dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(portal()).withContext('沒溢出').toBeNull();
    host().dispatchEvent(new Event('mouseleave'));
    fixture.componentInstance.width = 20;
    fixture.componentInstance.shown = '一段一定會溢出的很長很長很長的字';
    fixture.detectChanges();
    host().dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(portal()).withContext('溢出').not.toBeNull();
    host().dispatchEvent(new Event('mouseleave'));
    tick();
  }));

  it('有給判斷：host 能不能用 Tab 停到由使用端管，不掛 tabindex（溢出也不掛）', fakeAsync(() => {
    fixture.componentInstance.width = 20;
    fixture.componentInstance.shown = '一段一定會溢出的很長很長很長的字';
    fixture.detectChanges();
    tick();
    expect(overflowsHost()).toBeTrue();
    expect(host().hasAttribute('tabindex')).withContext('有給判斷').toBeFalse();
  }));

  it('對照：沒給判斷（null）時照原本，溢出就掛 tabindex=0', fakeAsync(() => {
    fixture.componentInstance.isTruncated = null;
    fixture.componentInstance.width = 20;
    fixture.componentInstance.shown = '一段一定會溢出的很長很長很長的字';
    fixture.detectChanges();
    tick();
    expect(host().getAttribute('tabindex')).toBe('0');
  }));

  it('isShown：關著 false、排著要開還沒開 false、開著 true、關掉後 false', fakeAsync(() => {
    fixture.detectChanges();
    expect(dir().isShown).toBeFalse();
    host().dispatchEvent(new Event('mouseenter'));
    tick(100);
    expect(dir().isShown).withContext('排著').toBeFalse();
    tick(200);
    expect(dir().isShown).withContext('開著').toBeTrue();
    dir().onHide();
    tick();
    expect(dir().isShown).withContext('關掉').toBeFalse();
    expect(portal()).toBeNull();
  }));
});

@Component({
  standalone: true,
  imports: [TooltipDirective],
  template: `
    <div class="row-a" #a style="padding: 20px"><span class="host" [appTooltip]="'全名'" [appTooltipHoverTarget]="useB ? b : a">名稱</span></div>
    <div class="row-b" #b style="padding: 20px">另一列</div>
  `,
})
class HoverTargetHostComponent {
  useB = false;
}

/**
 * appTooltipHoverTarget（2026-12-23 第二輪複審 nit 1）：滑過哪個元素算滑過。
 * 原本只在初始化讀一次，之後換成別的元素，滑進新的元素不會顯示、滑進舊的照樣顯示
 */
describe('TooltipDirective — appTooltipHoverTarget', () => {
  let fixture: ComponentFixture<HoverTargetHostComponent>;
  const el = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement;
  const shown = () => document.querySelector('app-tooltip-portal') !== null;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HoverTargetHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HoverTargetHostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  it('滑進外層（不是 host 本身）就顯示，滑出外層就關', fakeAsync(() => {
    el('.row-a').dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(shown()).withContext('滑進外層').toBeTrue();
    el('.row-a').dispatchEvent(new Event('mouseleave'));
    tick(300);
    expect(shown()).withContext('滑出外層').toBeFalse();
  }));

  it('滑進 host 本身不算：只看給的外層', fakeAsync(() => {
    el('.host').dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(shown()).toBeFalse();
  }));

  it('之後換成別的元素：滑進新的顯示，滑進舊的不顯示', fakeAsync(() => {
    fixture.componentInstance.useB = true;
    fixture.detectChanges();
    el('.row-a').dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(shown()).withContext('舊的外層').toBeFalse();
    el('.row-a').dispatchEvent(new Event('mouseleave'));
    el('.row-b').dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(shown()).withContext('新的外層').toBeTrue();
    el('.row-b').dispatchEvent(new Event('mouseleave'));
    tick(300);
    expect(shown()).withContext('滑出新的外層').toBeFalse();
  }));

  it('滑過顯示中換掉外層、滑鼠不在新的外層上：提示關掉（不然再也收不到滑出）', fakeAsync(() => {
    el('.row-a').dispatchEvent(new Event('mouseenter'));
    tick(300);
    expect(shown()).toBeTrue();
    fixture.componentInstance.useB = true;
    fixture.detectChanges();
    tick(300);
    expect(shown()).toBeFalse();
  }));
});

/**
 * appTooltipFocusWithin（2026-12-28）：host 裡面的東西拿到焦點也算。
 * 給 host 是外框、真正拿焦點的是裡面那顆按鈕的使用端（#icon-btn：提示掛在外框，停用的按鈕收不到滑鼠事件，停用時的提示才顯示得出來）。
 * focus、blur 不會冒泡，掛在外框上收不到裡面按鈕的；開了這個改聽 focusin、focusout，焦點在 host 裡面移動不算離開
 */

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

@Component({
  standalone: true,
  imports: [TooltipDirective],
  template: `
    <div class="host" [appTooltip]="text" [appTooltipFocusWithin]="within" [appTooltipFocusTrigger]="trigger"
      [appTooltipEscapeStops]="esc" [appTooltipShowWhenTextAppears]="appears" [appTooltipHideOnPress]="press">
      <button class="in1" type="button">一</button>
      <button class="in2" type="button">二</button>
    </div>
    <button class="out" type="button">外面</button>
  `,
})
class FocusWithinHostComponent {
  text = '說明';
  within = true;
  trigger: 'any' | 'keyboard' = 'any';
  esc: boolean | 'focus' = false;
  appears = false;
  press = false;
}

describe('TooltipDirective — appTooltipFocusWithin', () => {
  let fixture: ComponentFixture<FocusWithinHostComponent>;
  const el = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement;
  const shown = () => document.querySelector('app-tooltip-portal') !== null;
  const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  const keyboard = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));

  /** 每次重新建：appTooltipFocusWithin 在畫面畫出來時決定聽哪種焦點事件 */
  function render(patch: Partial<FocusWithinHostComponent> = {}): void {
    fixture = TestBed.createComponent(FocusWithinHostComponent);
    Object.assign(fixture.componentInstance, patch);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FocusWithinHostComponent] }).compileComponents();
  });

  afterEach(() => {
    moveFocus(null);
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  it('沒開（預設）：裡面的按鈕拿到焦點不顯示（原本的行為不變）', fakeAsync(() => {
    render({ within: false });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    expect(shown()).toBeFalse();
  }));

  it('開了：裡面的按鈕拿到焦點就顯示；焦點移到 host 外面就關', fakeAsync(() => {
    render();
    pointer();
    moveFocus(el('.in1'));
    tick(300);
    expect(shown()).withContext('裡面拿到焦點').toBeTrue();
    moveFocus(el('.out'));
    tick();
    expect(shown()).withContext('移到外面').toBeFalse();
  }));

  it('開了＋keyboard：最後一次操作是滑鼠不顯示；是鍵盤才顯示', fakeAsync(() => {
    render({ trigger: 'keyboard' });
    pointer();
    moveFocus(el('.in1'));
    tick(300);
    expect(shown()).withContext('滑鼠').toBeFalse();
    moveFocus(el('.out'));
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    expect(shown()).withContext('鍵盤').toBeTrue();
  }));

  it('焦點在 host 裡面移動（一 → 二）：不算離開，提示留著、不重排', fakeAsync(() => {
    render();
    moveFocus(el('.in1'));
    tick(300);
    const before = document.querySelector('app-tooltip-portal');
    expect(before).not.toBeNull();
    moveFocus(el('.in2'));
    tick(300);
    expect(document.querySelector('app-tooltip-portal')).withContext('同一個提示框').toBe(before);
  }));

  it('焦點離開到視窗外（relatedTarget 是 null）：關', fakeAsync(() => {
    render();
    moveFocus(el('.in1'));
    tick(300);
    expect(shown()).toBeTrue();
    moveFocus(null);
    tick();
    expect(shown()).toBeFalse();
  }));

  it('焦點讓它出現的：滑鼠經過再移開不關（焦點還在 host 裡面）', fakeAsync(() => {
    render();
    moveFocus(el('.in1'));
    tick(300);
    el('.host').dispatchEvent(new MouseEvent('mouseenter'));
    el('.host').dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(shown()).toBeTrue();
  }));

  it('appTooltipShowWhenTextAppears：焦點在裡面的按鈕上時字才出現，接著顯示', fakeAsync(() => {
    render({ text: '', appears: true, trigger: 'keyboard' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    expect(shown()).toBeFalse();
    fixture.componentInstance.text = '說明';
    fixture.detectChanges();
    tick(300);
    expect(shown()).toBeTrue();
  }));

  it('appTooltipEscapeStops：焦點在裡面的按鈕上按 Esc，只關提示框、不往外傳', fakeAsync(() => {
    let outer = 0;
    const onDoc = (e: KeyboardEvent) => { if (e.key === 'Escape') outer++; };
    document.addEventListener('keydown', onDoc);
    try {
      render({ esc: true });
      moveFocus(el('.in1'));
      tick(300);
      expect(shown()).toBeTrue();
      el('.in1').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      tick();
      expect(shown()).toBeFalse();
      expect(outer).toBe(0);
    } finally {
      document.removeEventListener('keydown', onDoc);
    }
  }));
});

/**
 * 2026-12-28 第二輪審查的修正：Esc 只攔焦點叫出的（'focus'）、按下收起後字變了照焦點顯示新的字（N2）、
 * 切到別的視窗再切回來、焦點被瀏覽器還回來時照切走前的狀態（N3）
 */
describe('TooltipDirective — 第二輪審查修正', () => {
  let fixture: ComponentFixture<FocusWithinHostComponent>;
  const el = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement;
  const texts = () => Array.from(document.querySelectorAll('app-tooltip-portal')).map((p) => p.textContent!.trim());
  const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  const keyboard = (key = 'Tab') => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  const hover = () => el('.host').dispatchEvent(new MouseEvent('mouseenter'));
  const leave = () => el('.host').dispatchEvent(new MouseEvent('mouseleave'));
  const esc = () => el('.in1').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  // 切到別的視窗：頁面只收到 Cmd，焦點的元素失焦（relatedTarget 是 null），視窗本身 blur
  const leaveWindow = () => {
    keyboard('Meta');
    moveFocus(null);
    window.dispatchEvent(new FocusEvent('blur'));
  };
  // 切回來：視窗 focus，瀏覽器把焦點還給原本的元素（沒有按鍵、沒有滑鼠）
  const comeBack = (to: HTMLElement) => {
    window.dispatchEvent(new FocusEvent('focus'));
    moveFocus(to);
  };
  let outer = 0;
  const onDoc = (e: KeyboardEvent) => { if (e.key === 'Escape') outer++; };

  function render(patch: Partial<FocusWithinHostComponent> = {}): void {
    fixture = TestBed.createComponent(FocusWithinHostComponent);
    Object.assign(fixture.componentInstance, patch);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  }
  function setText(t: string): void {
    fixture.componentInstance.text = t;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    outer = 0;
    document.addEventListener('keydown', onDoc);
    await TestBed.configureTestingModule({ imports: [FocusWithinHostComponent] }).compileComponents();
  });

  afterEach(() => {
    document.removeEventListener('keydown', onDoc);
    moveFocus(null);
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
    // 清掉「剛從別的視窗回來」，不影響後面的測試
    pointer();
  });

  it("appTooltipEscapeStops='focus'：焦點叫出的提示，第一次 Esc 只關提示、不往外傳", fakeAsync(() => {
    render({ trigger: 'keyboard', esc: 'focus' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    expect(texts()).toEqual(['說明']);
    esc();
    tick();
    expect(texts()).toEqual([]);
    expect(outer).toBe(0);
  }));

  it("appTooltipEscapeStops='focus'：滑過出現的提示、焦點是滑鼠點來的，Esc 關提示也傳給外層（用滑鼠點開浮層後，第一次 Esc 就關得掉浮層）", fakeAsync(() => {
    render({ trigger: 'keyboard', esc: 'focus', press: true });
    hover();
    tick(300);
    expect(texts()).withContext('滑過').toEqual(['說明']);
    pointer();
    moveFocus(el('.in1'));
    el('.in1').click();
    tick();
    expect(texts()).withContext('點了、滑鼠還在上面').toEqual(['說明']);
    esc();
    tick();
    expect(outer).withContext('外層收到這次 Esc').toBe(1);
    expect(texts()).withContext('提示也關了').toEqual([]);
  }));

  it('對照：appTooltipEscapeStops=true 時，滑過出現的也攔（原本的行為，app-button 用這個）', fakeAsync(() => {
    render({ trigger: 'keyboard', esc: true });
    hover();
    tick(300);
    pointer();
    moveFocus(el('.in1'));
    esc();
    tick();
    expect(outer).toBe(0);
  }));

  it('按下收起之後焦點還在、字變了（複製換成已複製）：照拿到焦點顯示新的字，滑鼠經過再移開也不收', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true, text: '複製' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    keyboard('Enter');
    el('.in1').click();
    tick();
    expect(texts()).withContext('按下收起').toEqual([]);
    setText('已複製');
    tick(300);
    expect(texts()).withContext('字變了').toEqual(['已複製']);
    hover();
    leave();
    tick();
    expect(texts()).withContext('焦點還在').toEqual(['已複製']);
  }));

  it('按下收起之後字沒變（預覽）：不再出現，Esc 照常傳給外層', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true, esc: 'focus' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    keyboard('Enter');
    el('.in1').click();
    tick(1000);
    expect(texts()).toEqual([]);
    esc();
    tick();
    expect(outer).toBe(1);
  }));

  it('按下收起、焦點離開之後字才變：不出現', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true, text: '複製' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    el('.in1').click();
    tick();
    keyboard();
    moveFocus(el('.out'));
    setText('已複製');
    tick(300);
    expect(texts()).toEqual([]);
  }));

  it('按下收起、Tab 移走、再用滑鼠點回來之後字才變：不出現（滑鼠點回來不算用鍵盤移來）', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true, text: '複製' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    el('.in1').click();
    tick();
    keyboard();
    moveFocus(el('.out'));
    pointer();
    moveFocus(el('.in1'));
    setText('已複製');
    tick(300);
    expect(texts()).toEqual([]);
  }));

  it('按下收起之後焦點沒有發 focusout 就不見了（例：元素被拿掉）、字才變：不出現（顯示前確認焦點還在）', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true, text: '複製' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    el('.in1').click();
    tick();
    // focusout 傳不到 host
    const stop = (e: Event) => e.stopPropagation();
    el('.in1').addEventListener('focusout', stop);
    moveFocus(el('.out'));
    el('.in1').removeEventListener('focusout', stop);
    setText('已複製');
    tick(300);
    expect(texts()).toEqual([]);
  }));

  it('用 Esc 關掉新的字之後字又變：不出現（使用者已經關掉了）', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true, esc: 'focus', text: '列印' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    el('.in1').click();
    setText('產生 PDF 中');
    tick(300);
    expect(texts()).toEqual(['產生 PDF 中']);
    esc();
    tick();
    setText('列印');
    tick(300);
    expect(texts()).toEqual([]);
  }));

  it('切到別的視窗再切回來：切走前看得到（鍵盤叫出的），焦點還回來時再出現', fakeAsync(() => {
    render({ trigger: 'keyboard' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    leaveWindow();
    tick();
    expect(texts()).withContext('切走').toEqual([]);
    comeBack(el('.in1'));
    tick(300);
    expect(texts()).withContext('切回來').toEqual(['說明']);
  }));

  it('按下收起之後切到別的視窗再切回來：不出現（浮層開著時不會又浮上來、吃掉 Esc）', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true, esc: 'focus' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    keyboard('Enter');
    el('.in1').click();
    tick();
    leaveWindow();
    comeBack(el('.in1'));
    tick(300);
    expect(texts()).toEqual([]);
    esc();
    tick();
    expect(outer).toBe(1);
  }));

  // 2026-12-28 第三輪審查 2：記的是「切走前看不看得到」，不是「焦點有沒有讓它出現過」
  it('鍵盤叫出的提示被別的關掉（互斥、onHide）之後切走再切回來：不出現', fakeAsync(() => {
    render({ trigger: 'keyboard' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    expect(texts()).toEqual(['說明']);
    fixture.debugElement.query(By.directive(TooltipDirective)).injector.get(TooltipDirective).onHide();
    tick();
    expect(texts()).withContext('被關掉').toEqual([]);
    leaveWindow();
    comeBack(el('.in1'));
    tick(300);
    expect(texts()).toEqual([]);
  }));

  // 2026-12-28 第三輪審查 3：「按下收起」只算按下的那一次，失焦就清
  it('按下收起、Tab 移走再 Tab 回來、提示被別的關掉之後字才變：不出現', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true, text: '複製' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    el('.in1').click();
    tick();
    keyboard();
    moveFocus(el('.out'));
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    expect(texts()).withContext('Tab 回來').toEqual(['複製']);
    fixture.debugElement.query(By.directive(TooltipDirective)).injector.get(TooltipDirective).onHide();
    tick();
    setText('已複製');
    tick(300);
    expect(texts()).toEqual([]);
  }));

  it('用滑鼠點過之後切到別的視窗再切回來：不出現；回來後按 Tab 移走再移回來照常出現', fakeAsync(() => {
    render({ trigger: 'keyboard' });
    pointer();
    moveFocus(el('.in1'));
    tick(300);
    leaveWindow();
    comeBack(el('.in1'));
    tick(300);
    expect(texts()).withContext('切回來').toEqual([]);
    keyboard();
    moveFocus(el('.out'));
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    expect(texts()).withContext('Tab 回來').toEqual(['說明']);
  }));
});

/**
 * 2026-12-28 第一輪審查的修正：focusWithin 的判斷前後一致、Esc 之後滑過照常、在 host 裡面移動的兩道防護、按下就收、
 * 滑鼠拿到焦點時不回到 zone
 */
describe('TooltipDirective — appTooltipFocusWithin 第一輪審查修正', () => {
  let fixture: ComponentFixture<FocusWithinHostComponent>;
  const el = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement;
  const shown = () => document.querySelector('app-tooltip-portal') !== null;
  const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  const keyboard = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
  const hover = () => el('.host').dispatchEvent(new MouseEvent('mouseenter'));
  const leave = () => el('.host').dispatchEvent(new MouseEvent('mouseleave'));

  function render(patch: Partial<FocusWithinHostComponent> = {}): void {
    fixture = TestBed.createComponent(FocusWithinHostComponent);
    Object.assign(fixture.componentInstance, patch);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FocusWithinHostComponent] }).compileComponents();
  });

  afterEach(() => {
    moveFocus(null);
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  it('畫面畫出來之後把 focusWithin 改掉：照畫出來時的算（聽的事件與「焦點還在不在」用同一個值）', fakeAsync(() => {
    render({ trigger: 'keyboard' });
    fixture.componentInstance.within = false;
    fixture.detectChanges();
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    expect(shown()).withContext('裡面拿到焦點').toBeTrue();
    hover();
    leave();
    tick();
    expect(shown()).withContext('滑鼠經過再移開，焦點還在裡面').toBeTrue();
  }));

  it('用 Esc 關掉鍵盤叫出的提示後，滑過再出現的：滑鼠移開就收', fakeAsync(() => {
    render({ trigger: 'keyboard', esc: true });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    el('.in1').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    tick();
    expect(shown()).withContext('Esc 收起').toBeFalse();
    hover();
    tick(300);
    expect(shown()).withContext('滑過出現').toBeTrue();
    leave();
    tick();
    expect(shown()).withContext('移開').toBeFalse();
  }));

  it('焦點在 host 裡面移動時，焦點怎麼來的照第一次記：鍵盤移進來、之後動了滑鼠、程式把焦點移到裡面另一顆，字才出現也照鍵盤顯示', fakeAsync(() => {
    render({ trigger: 'keyboard', appears: true, text: '' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    pointer();
    moveFocus(el('.in2'));
    fixture.componentInstance.text = '說明';
    fixture.detectChanges();
    tick(300);
    expect(shown()).toBeTrue();
  }));

  it('焦點在 host 裡面移動不算離開：之後滑鼠經過再移開，提示留著', fakeAsync(() => {
    render({ trigger: 'keyboard' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    moveFocus(el('.in2'));
    tick();
    hover();
    leave();
    tick();
    expect(shown()).toBeTrue();
  }));

  it('appTooltipHideOnPress：用鍵盤移到後按下，提示收起、焦點留著；之後滑過照常、移開就收', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    expect(shown()).withContext('鍵盤移到').toBeTrue();
    el('.in1').click();
    tick();
    expect(shown()).withContext('按下').toBeFalse();
    expect(document.activeElement).withContext('焦點留著').toBe(el('.in1'));
    hover();
    tick(300);
    expect(shown()).withContext('滑過').toBeTrue();
    leave();
    tick();
    expect(shown()).withContext('移開').toBeFalse();
  }));

  it('appTooltipHideOnPress：還在等 0.3 秒時按下，之後也不出現', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true });
    keyboard();
    moveFocus(el('.in1'));
    tick(100);
    el('.in1').click();
    tick(300);
    expect(shown()).toBeFalse();
  }));

  it('appTooltipHideOnPress：滑過出現的，點了不收（滑鼠還停在上面）', fakeAsync(() => {
    render({ trigger: 'keyboard', press: true });
    pointer();
    hover();
    tick(300);
    el('.in1').click();
    tick();
    expect(shown()).toBeTrue();
    leave();
    tick();
  }));

  it('沒開 appTooltipHideOnPress（預設）：按下不收（原本的行為不變）', fakeAsync(() => {
    render({ trigger: 'keyboard' });
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    el('.in1').click();
    tick();
    expect(shown()).toBeTrue();
  }));

  it('keyboard 觸發、最後一次操作是滑鼠：拿到焦點時不回到 Angular 的 zone（不多跑一輪整頁變更偵測）', fakeAsync(() => {
    render({ trigger: 'keyboard' });
    const zone = TestBed.inject(NgZone);
    const run = spyOn(zone, 'run').and.callThrough();
    pointer();
    moveFocus(el('.in1'));
    tick(300);
    expect(shown()).toBeFalse();
    expect(run).not.toHaveBeenCalled();
  }));
});

/**
 * 使用端開了 Angular 動畫（provideAnimations）：元素的移除不會馬上做，排到這一輪畫面更新結束時才一起做。
 * 焦點若在畫面更新「之後」才被移走（例：對話框打開、內容畫好後把焦點放到第一顆按鈕），
 * 這時關掉提示，移除就會排到下一輪；之後沒有任何操作，提示框就一直留在畫面上，蓋在對話框上面。
 * 平台用鍵盤在「版本更新」圖示按鈕上按 Enter 打開對話框時實際出現（2026-12-28 臨時 server 實測）。
 * DS 的範例網站沒開動畫，所以只在這裡用 provideAnimations 重現
 */
describe('TooltipDirective — 使用端開了 Angular 動畫', () => {
  let fixture: ComponentFixture<FocusWithinHostComponent>;
  const el = (sel: string) => fixture.nativeElement.querySelector(sel) as HTMLElement;
  const portals = () => document.querySelectorAll('app-tooltip-portal').length;
  const keyboard = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FocusWithinHostComponent],
      providers: [provideAnimations()],
    }).compileComponents();
    fixture = TestBed.createComponent(FocusWithinHostComponent);
    fixture.componentInstance.trigger = 'keyboard';
    document.body.appendChild(fixture.nativeElement);
    // 掛到 ApplicationRef 上，跟真的 app 一樣由 tick 更新畫面（動畫引擎在每輪更新的最後才做排著的移除）
    TestBed.inject(ApplicationRef).attachView(fixture.componentRef.hostView);
    fixture.detectChanges();
  });

  afterEach(() => {
    moveFocus(null);
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  function showByKeyboard(): void {
    keyboard();
    moveFocus(el('.in1'));
    tick(300);
    expect(portals()).withContext('先用鍵盤讓它出現').toBe(1);
  }

  it('對照：焦點平常移走，接著的那一輪畫面更新把提示框拿掉', fakeAsync(() => {
    showByKeyboard();
    moveFocus(el('.out'));
    // 真的 app 裡，焦點事件結束後 Angular 會自己跑一輪更新；測試環境不會，這裡手動跑
    TestBed.inject(ApplicationRef).tick();
    expect(portals()).toBe(0);
  }));

  // 不用 fakeAsync：假時鐘下 Angular 的更新排程會留計時器、手動清又會巢狀呼叫 tick。這裡在 tick 回來的當下就檢查，不等下一輪
  it('焦點在畫面更新之後才移走：提示框在這一輪結束時就從畫面拿掉，不留到下一次操作', async () => {
    keyboard();
    moveFocus(el('.in1'));
    await new Promise((r) => setTimeout(r, 350));
    expect(portals()).withContext('先用鍵盤讓它出現').toBe(1);
    const out = el('.out');
    afterNextRender(() => moveFocus(out), { injector: TestBed.inject(Injector) });
    // 這一輪更新的最後才移走焦點；之後沒有下一輪
    TestBed.inject(ApplicationRef).tick();
    expect(document.activeElement).withContext('焦點真的移走了').toBe(out);
    expect(portals()).toBe(0);
  });
});
