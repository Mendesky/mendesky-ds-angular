import { ApplicationRef, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { REMOVE_STYLES_ON_COMPONENT_DESTROY } from '@angular/platform-browser';
import { ActionMenuComponent } from './action-menu/action-menu.component';
import { MenuItemComponent } from './menu-item/menu-item.component';
import { SelectComponent } from './select/select.component';
import { AutocompleteComponent } from './autocomplete/autocomplete.component';
import { DatePickerComponent } from './date-picker/date-picker.component';
import { TemplateVarPanelComponent } from './template-var-panel/template-var-panel.component';

/**
 * 彈出元件的進出場（本體 site/guide/motion.md「彈出元件的進出場」）：
 * - 打開：從觸發點那一側展開（原點跟著實際開的方向），150ms、var(--ease-enter)
 * - 關閉：縮回觸發點，100ms、var(--ease-exit)；播放期間點不到、報讀讀不到、不留 id，播完移除
 * - 使用端沒把 REMOVE_STYLES_ON_COMPONENT_DESTROY 設成 false 時，關閉照舊直接移除
 * - 減少動態：只淡入淡出
 * 全部從真的 DOM 與瀏覽器的動畫物件查。
 */

const OPTS = [
  { value: 'a', label: '選項一' },
  { value: 'b', label: '選項二' },
  { value: 'c', label: '選項三' },
  { value: 'd', label: '選項四' },
];

@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent, SelectComponent, AutocompleteComponent, DatePickerComponent, TemplateVarPanelComponent],
  template: `
    <div class="zone" [style.position]="'fixed'" [style.left.px]="16" [style.top.px]="atBottom ? null : 16" [style.bottom.px]="atBottom ? 4 : null"
         style="display:flex; gap:16px; align-items:flex-end">
      <div class="menu-anchor" style="width:40px; height:24px; position:relative">
        <button class="menu-trigger" type="button" (click)="menu.set(!menu())">開</button>
        @if (menu()) {
          <app-action-menu ariaLabel="動作" [anchorEl]="anchor" (closeMenu)="menu.set(false)">
            <app-menu-item label="第一項" (itemClick)="menu.set(false)"></app-menu-item>
            <app-menu-item label="第二項" (itemClick)="menu.set(false)"></app-menu-item>
          </app-action-menu>
        }
      </div>
      @if (pointMenu()) {
        <app-action-menu ariaLabel="定點" [fixedMode]="true" [fixedLeft]="200" [fixedTop]="140" (closeMenu)="pointMenu.set(false)">
          <app-menu-item label="第一項" (itemClick)="pointMenu.set(false)"></app-menu-item>
        </app-action-menu>
      }
      <app-select style="display:block; width:160px" [options]="opts"></app-select>
      <app-autocomplete style="display:block; width:160px" [options]="opts"></app-autocomplete>
      <app-date-picker style="display:block; width:160px" mode="day"></app-date-picker>
      <div style="position:relative; width:40px; height:40px"><app-template-var-panel></app-template-var-panel></div>
    </div>
  `,
})
class HostComponent {
  opts = OPTS;
  atBottom = false;
  menu = signal(false);
  pointMenu = signal(false);
  get anchor(): HTMLElement { return document.querySelector('.menu-trigger') as HTMLElement; }
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const EASE_ENTER = 'cubic-bezier(0.215, 0.61, 0.355, 1)';
const EASE_EXIT = 'cubic-bezier(0.4, 0, 1, 1)';

interface Kind {
  name: string;
  /** 打開，回傳面板外框（定位服務設定位置、播動畫的那一層） */
  open: (f: ComponentFixture<HostComponent>) => Promise<HTMLElement>;
  close: (f: ComponentFixture<HostComponent>) => Promise<void>;
  /** 觸發點（量原點用） */
  trigger: () => HTMLElement;
  gap: number;
}

const tick = () => TestBed.inject(ApplicationRef).tick();
const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const live = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel)).filter((e) => !e.classList.contains('ds-overlay-leaving'));

const KINDS: Kind[] = [
  {
    name: '動作選單',
    gap: 6,
    trigger: () => q('.menu-trigger'),
    open: async (f) => { f.componentInstance.menu.set(true); f.detectChanges(); return live('app-action-menu')[0]; },
    close: async (f) => { f.componentInstance.menu.set(false); f.detectChanges(); },
  },
  {
    name: '下拉選單',
    gap: 4,
    trigger: () => q('app-select .select-wrap'),
    open: async (f) => { q('app-select .select-wrap').click(); f.detectChanges(); tick(); return live('app-select-panel')[0]; },
    close: async (f) => { q('app-select .select-wrap').click(); f.detectChanges(); tick(); },
  },
  {
    name: '自動完成',
    gap: 4,
    trigger: () => q('app-autocomplete .autocomplete-box'),
    open: async (f) => { q('app-autocomplete input').dispatchEvent(new Event('focus')); f.detectChanges(); tick(); return live('app-autocomplete-panel')[0]; },
    close: async (f) => {
      q('app-autocomplete input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      f.detectChanges(); tick();
    },
  },
  {
    name: '日期選擇器',
    gap: 4,
    trigger: () => q('app-date-picker'),
    open: async (f) => { q('app-date-picker .dp-trigger').click(); f.detectChanges(); tick(); return live('app-date-panel')[0]; },
    close: async (f) => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      f.detectChanges(); tick();
    },
  },
  {
    name: '變數插入面板',
    gap: 6,
    trigger: () => q('.tvp-trigger'),
    open: async (f) => { q('.tvp-trigger').click(); f.detectChanges(); await frame(); f.detectChanges(); return live('.tvp-panel')[0]; },
    close: async (f) => { q('.tvp-trigger').click(); f.detectChanges(); },
  },
];

function setup(keepStyles: boolean, atBottom = false): ComponentFixture<HostComponent> {
  TestBed.configureTestingModule({
    imports: [HostComponent],
    providers: keepStyles ? [{ provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }] : [],
  });
  const f = TestBed.createComponent(HostComponent);
  f.componentInstance.atBottom = atBottom;
  document.body.appendChild(f.nativeElement);
  f.detectChanges();
  return f;
}

async function cleanup(f: ComponentFixture<HostComponent>): Promise<void> {
  f.destroy();
  (f.nativeElement as HTMLElement).remove();
  // 銷毀時開著的面板會在這一輪結束（microtask）才放回 body 播縮回；等它放回來再一起清掉，不留給下一條測試
  await Promise.resolve(); await Promise.resolve();
  document.querySelectorAll('app-action-menu, app-select-panel, app-autocomplete-panel, app-date-panel, .tvp-panel').forEach((e) => e.remove());
}

/** 觸發點中線相對於面板左緣的 x（夾在面板寬度內） */
function expectedX(panel: HTMLElement, trigger: HTMLElement): number {
  const p = panel.getBoundingClientRect();
  const t = trigger.getBoundingClientRect();
  return Math.round(Math.max(0, Math.min(p.width, t.left + t.width / 2 - p.left)));
}

describe('彈出元件進出場', () => {
  let fixture: ComponentFixture<HostComponent>;
  afterEach(async () => cleanup(fixture));

  for (const k of KINDS) {
    describe(k.name, () => {
      it('打開：150ms 淡入放大，原點在面板上緣外、對齊觸發點中線', async () => {
        fixture = setup(false);
        const panel = await k.open(fixture);
        expect(panel).withContext('面板有打開').toBeTruthy();
        const cs = getComputedStyle(panel);
        expect(cs.animationName).toContain('ds-popover-in');
        expect(cs.animationDuration).toBe('0.15s');
        expect(cs.animationTimingFunction).toBe(EASE_ENTER);
        // 打開的同一刻就定好位、原點就在觸發點那一側（不等下一幀，進場動畫第一幀才對）
        expect(panel.style.transformOrigin.endsWith(` -${k.gap}px`)).withContext(`打開當下的原點：${panel.style.transformOrigin}`).toBeTrue();
        await frame();
        panel.getAnimations().forEach((a) => a.finish());
        const [x, y] = panel.style.transformOrigin.split(' ');
        expect(y).toBe(`-${k.gap}px`);
        expect(Math.abs(parseFloat(x) - expectedX(panel, k.trigger()))).toBeLessThanOrEqual(1);
      });

      it('空間不夠翻到上方：原點改在面板下緣外', async () => {
        fixture = setup(false, true);
        const panel = await k.open(fixture);
        const originAtOpen = panel.style.transformOrigin;
        await frame();
        panel.getAnimations().forEach((a) => a.finish());
        const o = panel.style.transformOrigin;
        const x = o.slice(0, o.indexOf(' '));
        const y = o.slice(o.indexOf(' ') + 1);
        if (panel.getBoundingClientRect().bottom <= k.trigger().getBoundingClientRect().top) {
          expect(y).toBe(`calc(100% + ${k.gap}px)`);
          // 打開當下（面板內容已畫出、高度已知）就判斷要翻，原點不會先在上緣、下一幀才跳到下緣
          expect(originAtOpen).withContext('打開當下的原點').toContain(`calc(100% + ${k.gap}px)`);
        } else {
          // 自動完成在桌機上方要放得下 240px 才翻（stableFlipHeight）；測試視窗太矮時不翻，
          // 面板被往上推進視窗、蓋住一部分觸發點。原點仍要落在觸發點下緣（相對面板上緣的距離）
          expect(k.name).withContext('只有自動完成會因視窗太矮而不翻').toBe('自動完成');
          expect(Math.abs(parseFloat(y) - (k.trigger().getBoundingClientRect().bottom - panel.getBoundingClientRect().top))).toBeLessThanOrEqual(1);
        }
        expect(Math.abs(parseFloat(x) - expectedX(panel, k.trigger()))).toBeLessThanOrEqual(1);
      });

      it('使用端保留樣式時：關閉後留在原位播 100ms 縮回，點不到、報讀讀不到、不留 id，播完移除', async () => {
        fixture = setup(true);
        await k.open(fixture);
        await frame();
        const before = live(k.name === '變數插入面板' ? '.tvp-panel' : panelSel(k))[0];
        expect(before).withContext('關閉前面板在畫面上').toBeTruthy();
        before.getAnimations().forEach((a) => a.finish());
        const rectBefore = before.getBoundingClientRect();
        await k.close(fixture);
        await Promise.resolve(); await Promise.resolve();
        const leaving = document.querySelectorAll<HTMLElement>('.ds-overlay-leaving');
        expect(leaving.length).withContext('關閉後有一個正在縮回的面板').toBe(1);
        const ghost = leaving[0];
        expect(ghost.parentNode).toBe(document.body);
        expect(ghost.hasAttribute('inert')).toBeTrue();
        expect(ghost.getAttribute('aria-hidden')).toBe('true');
        expect(ghost.id).toBe('');
        expect(ghost.querySelectorAll('[id]').length).toBe(0);
        const cs = getComputedStyle(ghost);
        expect(cs.pointerEvents).toBe('none');
        expect(cs.animationName).toContain('ds-popover-out');
        expect(cs.animationDuration).toBe('0.1s');
        expect(cs.animationTimingFunction).toBe(EASE_EXIT);
        // 播完停在透明：animationend 到真正移除之間不會閃回原樣
        expect(cs.animationFillMode).toBe('forwards');
        // 樣式還在、位置沒動（不是沒有樣式的內容掉到頁面底部）
        const r = ghost.getBoundingClientRect();
        expect(Math.abs(r.left - rectBefore.left)).toBeLessThanOrEqual(rectBefore.width * 0.06);
        expect(Math.abs(r.top - rectBefore.top)).toBeLessThanOrEqual(rectBefore.height * 0.06 + 1);
        expect(cs.position).toBe('fixed');
        await wait(350);
        expect(ghost.isConnected).withContext('播完已移除').toBeFalse();
        expect(document.querySelectorAll('.ds-overlay-leaving').length).toBe(0);
      });

      it(k.name === '變數插入面板'
        ? '使用端沒改設定：一般關閉元件還在、樣式不會被拿掉，照樣播縮回'
        : '使用端沒改設定（Angular 預設會拿掉元件樣式）：關閉直接移除，不播動畫', async () => {
        fixture = setup(false);
        const panel = await k.open(fixture);
        await frame();
        expect(panel.isConnected).withContext('關閉前在畫面上').toBeTrue();
        await k.close(fixture);
        await Promise.resolve(); await Promise.resolve();
        if (k.name === '變數插入面板') {
          const ghost = document.querySelector('.tvp-panel.ds-overlay-leaving') as HTMLElement;
          expect(ghost).toBeTruthy();
          expect(getComputedStyle(ghost).borderTopLeftRadius).withContext('樣式還在').toBe('8px');
          return;
        }
        expect(document.querySelectorAll('.ds-overlay-leaving').length).toBe(0);
        expect(live(k.name === '變數插入面板' ? '.tvp-panel' : panelSel(k)).filter((e) => e.style.visibility !== 'hidden').length).toBe(0);
      });
    });
  }

  it('變數插入面板：元件銷毀時（使用端沒改設定，樣式會被拿掉）不留下縮回中的複本', async () => {
    fixture = setup(false);
    await KINDS[4].open(fixture);
    expect(live('.tvp-panel').length).withContext('打開了').toBe(1);
    fixture.destroy();
    await Promise.resolve(); await Promise.resolve();
    // 本尊交還元件外框（測試的根元件外框銷毀後仍留在頁面上，所以只看有沒有複本）
    expect(document.querySelectorAll('.tvp-panel.ds-overlay-leaving').length).toBe(0);
  });

  it('定點打開的動作選單（右鍵、快捷鍵）：打開當下原點就在那個點上', async () => {
    fixture = setup(false);
    fixture.componentInstance.pointMenu.set(true);
    fixture.detectChanges();
    const panel = live('app-action-menu')[0];
    const r = panel.getBoundingClientRect();
    expect(panel.style.transformOrigin).toBe(`${Math.round(200 - r.left)}px ${Math.round(140 - r.top)}px`);
    expect(panel.style.transformOrigin).toBe('0px 0px');
  });

  it('動作選單縮回期間再打開：新選單可以操作，舊的播完就移除，畫面上不會有兩個可操作的選單', async () => {
    fixture = setup(true);
    fixture.componentInstance.menu.set(true); fixture.detectChanges();
    fixture.componentInstance.menu.set(false); fixture.detectChanges();
    await Promise.resolve(); await Promise.resolve();
    expect(document.querySelectorAll('app-action-menu.ds-overlay-leaving').length).toBe(1);
    fixture.componentInstance.menu.set(true); fixture.detectChanges();
    const interactive = Array.from(document.querySelectorAll<HTMLElement>('app-action-menu')).filter((e) => !e.hasAttribute('inert'));
    expect(interactive.length).toBe(1);
    expect(interactive[0].classList).not.toContain('ds-overlay-leaving');
    await wait(350);
    expect(document.querySelectorAll('app-action-menu').length).toBe(1);
    // 新選單的項目點得到
    const item = document.querySelector('app-action-menu [role="menuitem"]') as HTMLElement;
    const r = item.getBoundingClientRect();
    expect(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('app-action-menu')).toBe(interactive[0]);
  });

  it('動作選單縮回時，底下的按鈕點得到（縮回中的選單不攔點擊）', async () => {
    fixture = setup(true);
    fixture.componentInstance.menu.set(true); fixture.detectChanges();
    await frame();
    const menu = live('app-action-menu')[0];
    const r = menu.getBoundingClientRect();
    const under = document.createElement('button');
    under.textContent = '底下的按鈕';
    Object.assign(under.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, zIndex: '1' });
    document.body.appendChild(under);
    let clicks = 0;
    under.addEventListener('click', () => clicks++);
    fixture.componentInstance.menu.set(false); fixture.detectChanges();
    await Promise.resolve(); await Promise.resolve();
    expect(document.querySelectorAll('app-action-menu.ds-overlay-leaving').length).withContext('縮回中').toBe(1);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) as HTMLElement;
    expect(hit).toBe(under);
    hit.click();
    expect(clicks).toBe(1);
    under.remove();
  });

  it('動作選單（選單模式）按 Esc 關閉：縮回動畫不影響焦點回到觸發鈕', async () => {
    fixture = setup(true);
    const trigger = q('.menu-trigger');
    trigger.focus();
    fixture.componentInstance.menu.set(true); fixture.detectChanges();
    await frame(); await frame();
    const first = document.querySelector('app-action-menu [role="menuitem"]') as HTMLElement;
    first.focus();
    expect(document.activeElement).toBe(first);
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    await Promise.resolve(); await Promise.resolve();
    expect(document.querySelectorAll('app-action-menu.ds-overlay-leaving').length).withContext('縮回中').toBe(1);
    expect(document.activeElement).toBe(trigger);
  });

  it('減少動態：五個元件都只淡入淡出（樣式表裡的 prefers-reduced-motion: reduce 區塊）', async () => {
    fixture = setup(true);
    for (const k of KINDS) await k.open(fixture);
    const fadeIn: string[] = [];
    const fadeOut: string[] = [];
    const keyframes = new Map<string, string>();
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try { rules = sheet.cssRules; } catch { continue; }
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSKeyframesRule) keyframes.set(rule.name, rule.cssText);
        if (!(rule instanceof CSSMediaRule) || !/prefers-reduced-motion:\s*reduce/.test(rule.conditionText)) continue;
        for (const inner of Array.from(rule.cssRules)) {
          if (!(inner instanceof CSSStyleRule)) continue;
          if (inner.style.animationName.includes('ds-popover-fade-in')) fadeIn.push(inner.selectorText);
          if (inner.style.animationName.includes('ds-popover-fade-out')) fadeOut.push(inner.selectorText);
        }
      }
    }
    for (const sel of ['app-action-menu', 'app-select-panel', 'app-autocomplete-panel', 'app-date-panel', '.tvp-panel']) {
      const host = sel.startsWith('.') ? sel : `[_nghost`;
      expect(fadeIn.some((s) => s.includes(host))).withContext(`${sel} 打開`).toBeTrue();
    }
    expect(fadeIn.length).toBeGreaterThanOrEqual(5);
    expect(fadeOut.length).toBeGreaterThanOrEqual(5);
    const fades = Array.from(keyframes.entries()).filter(([n]) => /ds-popover-fade-(in|out)$/.test(n));
    expect(fades.length).toBeGreaterThan(0);
    fades.forEach(([n, css]) => expect(css).withContext(n).not.toContain('scale'));
    // 一般情況的進出場：縮放 0.9 ↔ 1
    const motions = Array.from(keyframes.entries()).filter(([n]) => /ds-popover-(in|out)$/.test(n));
    expect(motions.length).toBeGreaterThan(0);
    motions.forEach(([n, css]) => expect(css).withContext(n).toMatch(/scale:\s*0\.9;/));
  });
});

function panelSel(k: Kind): string {
  return ({
    '動作選單': 'app-action-menu',
    '下拉選單': 'app-select-panel',
    '自動完成': 'app-autocomplete-panel',
    '日期選擇器': 'app-date-panel',
  } as Record<string, string>)[k.name];
}
