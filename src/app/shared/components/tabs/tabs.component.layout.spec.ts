import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TabItem, TabsAppearance, TabsComponent, TabsLayout } from './tabs.component';

/**
 * app-tabs 2026-12-28：layout="equal"（撐滿元件本身的寬度、頁籤平分）、TabItem 的 contentWidth（這顆不參加平分）與
 * dividerAfter（這顆後面畫分隔線）。
 *
 * 寬度只斷言關係（一樣寬、不小於內容寬、線離兩邊各 6px），不寫死像素：頁籤的內距、字型之後改了，這裡不用跟著改。
 * 「內容寬」用同一個外框、layout="content" 先畫一次量出來。
 * 強制色彩、每 1px 縮放不跳動、WebKit 的版面，Karma 量不到，在 scripts/check-tabs-equal.mjs 用 Playwright 量。
 */
@Component({
  standalone: true,
  imports: [TabsComponent],
  template: `
    <div class="frame" [style.width.px]="width" [style.display]="outer" style="padding:0 0 32px">
      <app-tabs ariaLabel="資料分組" [items]="items" [value]="value" [appearance]="appearance" [layout]="layout"
        (valueChange)="value = $event; changes.push($event)">
        @if (trailing) {
          <button type="button" class="trailing" style="width:40px;height:24px">加</button>
        }
      </app-tabs>
    </div>
  `,
})
class HostComponent {
  items: TabItem[] = [
    { value: 'a', label: '全部' },
    { value: 'b', label: '北區' },
    { value: 'c', label: '中區' },
    { value: 'd', label: '南區' },
  ];
  value: string | number | null = 'a';
  appearance: TabsAppearance = 'pill';
  layout: TabsLayout = 'equal';
  width = 600;
  outer: 'flex' | 'block' = 'block';
  trailing = false;
  changes: Array<string | number> = [];
}

/** 沒綁 layout：用元件的預設值。同一排右邊另有一個按鈕 */
@Component({
  standalone: true,
  imports: [TabsComponent],
  template: `
    <div style="width:600px;display:flex;gap:8px;font-size:14px">
      <app-tabs ariaLabel="資料分組" appearance="pill" value="a"
        [items]="[{ value: 'a', label: '全部' }, { value: 'b', label: '北區' }, { value: 'c', label: '中區資料' }]"></app-tabs>
      <button type="button" class="sib">新增資料</button>
    </div>
  `,
})
class DefaultHostComponent {}

/** 沒綁 layout、外層是一般的 block：元件撐滿整列（block 本來就這樣），托盤要照舊跟著內容寬 */
@Component({
  standalone: true,
  imports: [TabsComponent],
  template: `
    <div style="width:600px;font-size:14px">
      <app-tabs ariaLabel="資料分組" appearance="pill" value="a"
        [items]="[{ value: 'a', label: '全部' }, { value: 'b', label: '北區' }, { value: 'c', label: '中區資料' }]"></app-tabs>
    </div>
  `,
})
class DefaultBlockHostComponent {}

/**
 * layout="equal" 放進各種外層。元件本身跟一般的 block 一樣（2026-12-29 #130 第 2 輪）：
 * block、grid 裡自己撐滿；flex 外層裡多寬由使用端決定，這裡照說明檔寫的做法給。
 */
@Component({
  standalone: true,
  imports: [TabsComponent],
  template: `
    @switch (mode) {
      @case ('column') {
        <div class="outer" style="width:600px;height:400px;display:flex;flex-direction:column">
          <app-tabs ariaLabel="資料分組" appearance="pill" layout="equal" value="a" [items]="items"></app-tabs>
          <div class="content" style="flex:1">內容</div>
        </div>
      }
      @case ('column-center') {
        <div class="outer" style="width:600px;height:400px;display:flex;flex-direction:column;align-items:center">
          <app-tabs ariaLabel="資料分組" appearance="pill" layout="equal" value="a" [items]="items" style="align-self:stretch"></app-tabs>
          <div class="content" style="flex:1">內容</div>
        </div>
      }
      @case ('contents') {
        <div class="outer" style="width:600px;height:400px;display:flex;flex-direction:column">
          <div style="display:contents">
            <app-tabs ariaLabel="資料分組" appearance="pill" layout="equal" value="a" [items]="items"></app-tabs>
          </div>
          <div class="content" style="flex:1">內容</div>
        </div>
      }
      @case ('row') {
        <div class="outer" style="width:600px;display:flex;gap:8px;align-items:center">
          <app-tabs ariaLabel="資料分組" appearance="pill" layout="equal" value="a" [items]="items" style="flex:1 1 0;min-width:0"></app-tabs>
          <button type="button" class="sib">新增資料</button>
        </div>
      }
      @case ('wrap') {
        <div class="outer" style="width:600px;display:flex;flex-wrap:wrap;gap:8px">
          <app-tabs ariaLabel="資料分組" appearance="pill" layout="equal" value="a" [items]="items" style="flex:1 1 0;min-width:0"></app-tabs>
          <button type="button" class="sib">新增資料</button>
        </div>
      }
      @case ('block') {
        <div class="outer" style="width:600px">
          <app-tabs ariaLabel="資料分組" appearance="pill" layout="equal" value="a" [items]="items" style="margin:0 24px"></app-tabs>
        </div>
      }
      @case ('grid') {
        <div class="outer" style="width:600px;display:grid;grid-template-columns:1fr auto;gap:8px">
          <app-tabs ariaLabel="資料分組" appearance="pill" layout="equal" value="a" [items]="items"></app-tabs>
          <button type="button" class="sib">新增資料</button>
        </div>
      }
    }
  `,
})
class ContainerHostComponent {
  mode: 'column' | 'column-center' | 'contents' | 'row' | 'wrap' | 'block' | 'grid' = 'column';
  items: TabItem[] = [
    { value: 'a', label: '全部' },
    { value: 'b', label: '北區' },
    { value: 'c', label: '中區' },
  ];
}

/** 元素照內容的寬度：暫時拿掉 flex，量完還原 */
const maxContentWidth = (n: HTMLElement) => {
  const flex = n.style.flex, width = n.style.width;
  n.style.flex = 'none';
  n.style.width = 'max-content';
  const w = n.getBoundingClientRect().width;
  n.style.flex = flex;
  n.style.width = width;
  return w;
};

const raf = () => new Promise<void>(r => requestAnimationFrame(() => r()));

describe('TabsComponent — 撐滿平分、不參加平分、分隔線（2026-12-28）', () => {
  let fixture: ComponentFixture<HostComponent> | undefined;
  let host: HostComponent;
  let el: HTMLElement;

  const tabs = () => Array.from(el.querySelectorAll<HTMLElement>('[role="tab"]'));
  const dividers = () => Array.from(el.querySelectorAll<HTMLElement>('.tabs__divider'));
  const box = (n: Element) => n.getBoundingClientRect();
  const widths = () => tabs().map(t => box(t).width);
  const tray = () => el.querySelector<HTMLElement>('.tabs')!;
  const list = () => el.querySelector<HTMLElement>('[role="tablist"]')!;
  /** 每次都重畫：一開始就是要量的樣子 */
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
  /** 同樣的頁籤用 layout="content" 量出每顆的內容寬 */
  const contentWidths = (patch: Partial<HostComponent> = {}) => {
    render({ ...patch, layout: 'content', width: 2000 });
    return widths();
  };
  const send = (target: HTMLElement, k: string) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    fixture!.detectChanges();
  };

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    el?.remove();
  });

  describe('沒設定新的輸入：跟原本一樣', () => {
    it('沒有平分、分隔線的 class 與元素，膠囊托盤照內容寬', () => {
      const f = TestBed.createComponent(DefaultHostComponent);
      const root: HTMLElement = f.nativeElement;
      document.body.appendChild(root);
      f.detectChanges();
      try {
        const cmp = f.debugElement.query(d => d.componentInstance instanceof TabsComponent).componentInstance as TabsComponent;
        expect(cmp.layout).withContext('預設值').toBe('content');
        expect(root.querySelector('.tabs--equal')).toBeNull();
        expect(root.querySelector('.tabs__divider')).toBeNull();
        expect(root.querySelector('.tabs')!.getBoundingClientRect().width).withContext('托盤照內容寬，不撐滿 600px 的外層').toBeLessThan(400);
        // 平分的樣式沒有漏到預設：每顆頁籤、元件本身、同一排的按鈕都照自己的內容寬
        root.querySelectorAll<HTMLElement>('[role="tab"]').forEach((t, i) =>
          expect(Math.abs(t.getBoundingClientRect().width - maxContentWidth(t))).withContext(`第 ${i + 1} 顆照內容寬`).toBeLessThan(0.5));
        const appTabs = root.querySelector<HTMLElement>('app-tabs')!;
        expect(Math.abs(appTabs.getBoundingClientRect().width - root.querySelector('.tabs')!.getBoundingClientRect().width))
          .withContext('元件跟托盤一樣寬，不佔掉剩下的寬度').toBeLessThan(0.5);
        const sib = root.querySelector<HTMLElement>('.sib')!;
        expect(Math.abs(sib.getBoundingClientRect().width - maxContentWidth(sib))).withContext('同一排的按鈕照內容寬').toBeLessThan(0.5);
      } finally {
        f.destroy();
        root.remove();
      }
    });
  });

  describe('沒設定新的輸入、底線外觀（第 2 輪審查）', () => {
    it('尾端的自訂內容緊接在最後一顆頁籤後面，不被推到最右邊', () => {
      render({ appearance: 'underline', layout: 'content', trailing: true, width: 900 });
      const tabsEls = tabs();
      const end = el.querySelector('.tabs__end')!;
      expect(box(end).left - box(tabsEls[tabsEls.length - 1]).right).withContext('頁籤列沒有撐滿').toBeLessThan(24);
      expect(el.querySelector('.tabs--equal')).toBeNull();
    });
  });

  describe('沒設定新的輸入、外層是一般的 block', () => {
    it('膠囊托盤、每顆頁籤照內容寬，不撐滿 600px', () => {
      const f = TestBed.createComponent(DefaultBlockHostComponent);
      const root: HTMLElement = f.nativeElement;
      document.body.appendChild(root);
      f.detectChanges();
      try {
        const trayEl = root.querySelector<HTMLElement>('.tabs')!;
        expect(trayEl.getBoundingClientRect().width).withContext('托盤照內容寬').toBeLessThan(400);
        root.querySelectorAll<HTMLElement>('[role="tab"]').forEach((t, i) =>
          expect(Math.abs(t.getBoundingClientRect().width - maxContentWidth(t))).withContext(`第 ${i + 1} 顆照內容寬`).toBeLessThan(0.5));
      } finally {
        f.destroy();
        root.remove();
      }
    });
  });

  describe('layout="equal"', () => {
    it('撐滿：外層是 600px 的 block，托盤寬 600px；尾端的自訂內容貼著托盤右緣', () => {
      render({ trailing: true });
      expect(box(tray()).width).toBeCloseTo(600, 0);
      const end = el.querySelector('.tabs__end')!;
      // 托盤有 1px 白框；尾端外框（含右內距 8px）的右緣貼著框的內側
      expect(box(tray()).right - 1 - box(end).right).withContext('尾端內容靠右').toBeLessThan(0.5);
    });

    it('外層是 flex、使用端沒給元件寬度：元件跟一般的 div 一樣照內容寬，頁籤照內容寬，不撐破也不截字', () => {
      const natural = contentWidths();
      render({ outer: 'flex' });
      expect(box(tray()).width).withContext('不自己伸長').toBeLessThan(400);
      widths().forEach((w, i) => expect(Math.abs(w - natural[i])).withContext(`第 ${i + 1} 顆`).toBeLessThan(0.5));
    });

    it('夠寬時 4 顆一樣寬，文字置中', () => {
      render();
      const w = widths();
      expect(Math.max(...w) - Math.min(...w)).withContext(`寬度 ${w.map(n => n.toFixed(1)).join('／')}`).toBeLessThan(0.5);
      expect(w[0]).withContext('有平分到托盤的寬度，不是照內容寬').toBeGreaterThan(100);
      for (const t of tabs()) {
        const label = box(t.querySelector('.tabs__label')!);
        const r = box(t);
        expect(Math.abs((label.left + label.right) / 2 - (r.left + r.right) / 2)).withContext('文字置中').toBeLessThan(1);
      }
    });

    it('第一顆 contentWidth：照內容寬，其餘 3 顆平分剩下的', () => {
      const items: TabItem[] = [
        { value: 'a', label: '全部（4）', contentWidth: true },
        { value: 'b', label: '北區' },
        { value: 'c', label: '中區' },
        { value: 'd', label: '南區' },
      ];
      const natural = contentWidths({ items });
      render({ items });
      const w = widths();
      expect(Math.abs(w[0] - natural[0])).withContext(`第一顆 ${w[0]}，內容寬 ${natural[0]}`).toBeLessThan(0.5);
      const rest = w.slice(1);
      expect(Math.max(...rest) - Math.min(...rest)).toBeLessThan(0.5);
      expect(rest[0]).toBeGreaterThan(natural[1] + 20);
    });

    it('contentWidth 在中間那顆：照內容寬，兩邊照平分', () => {
      const items: TabItem[] = [
        { value: 'a', label: '北區' },
        { value: 'b', label: '全部（4）', contentWidth: true },
        { value: 'c', label: '南區' },
      ];
      const natural = contentWidths({ items });
      render({ items });
      const w = widths();
      expect(Math.abs(w[1] - natural[1])).toBeLessThan(0.5);
      expect(Math.abs(w[0] - w[2])).toBeLessThan(0.5);
      expect(w[0]).toBeGreaterThan(natural[0] + 20);
    });

    it('放不下：每顆不小於內容寬（不截字），頁籤列可以左右捲，右側漸淡', async () => {
      const items: TabItem[] = Array.from({ length: 8 }, (_, i) => ({ value: i, label: `第 ${i + 1} 組資料` }));
      const natural = contentWidths({ items });
      render({ items, value: 0, width: 300 });
      await raf();
      const w = widths();
      w.forEach((n, i) => expect(n).withContext(`第 ${i + 1} 顆 ${n}，內容寬 ${natural[i]}`).toBeGreaterThan(natural[i] - 0.5));
      for (const t of tabs()) {
        const label = t.querySelector<HTMLElement>('.tabs__label')!;
        expect(label.scrollWidth).withContext('名稱沒被截').toBeLessThanOrEqual(label.clientWidth);
      }
      expect(list().scrollWidth).toBeGreaterThan(list().clientWidth);
      expect(list().classList.contains('is-more-r')).toBeTrue();
    });

    it('放不下時選最後一顆：整顆捲進來、不在右側箭頭底下', async () => {
      const items: TabItem[] = Array.from({ length: 8 }, (_, i) => ({ value: i, label: `第 ${i + 1} 組資料` }));
      render({ items, value: 0, width: 300 });
      await raf();
      host.value = 7;
      fixture!.detectChanges();
      await raf();
      const fade = parseFloat(getComputedStyle(list()).getPropertyValue('--_fade'));
      const last = box(tabs()[7]);
      const l = box(list());
      expect(last.right).withContext('最後一顆整顆露出').toBeLessThanOrEqual(l.right + 0.5);
      expect(last.left).withContext('左邊不在左側箭頭底下').toBeGreaterThanOrEqual(l.left + fade - 0.5);
    });

    it('名稱前後有小標籤、狀態標記：一樣寬、不截字（全圓角前置標籤的頁籤不因為左內距較小而變窄）', () => {
      const items: TabItem[] = [
        { value: 'a', label: '第一組', prefixTags: [{ text: '10000001', color: 'White', shape: 'round' }] },
        { value: 'b', label: '第二組', tags: [{ text: '草稿', color: 'LightWhite' }, { text: '已封存', color: 'White' }] },
        { value: 'c', label: '第三組', status: { label: '需處理' } },
      ];
      render({ items, width: 900 });
      const w = widths();
      expect(Math.max(...w) - Math.min(...w)).toBeLessThan(0.5);
      for (const t of tabs()) expect(t.scrollWidth).withContext('頁籤內容沒被截').toBeLessThanOrEqual(t.clientWidth);
      expect(tabs()[2].querySelector('.tabs__status')).not.toBeNull();
    });

    it('全圓角前置標籤的頁籤：標籤和名稱一起置中、左右內距一樣（使用者 12-28 選 A）', () => {
      const items: TabItem[] = [
        { value: 'a', label: '第一組', prefixTags: [{ text: '10000001', color: 'White', shape: 'round' }] },
        { value: 'b', label: '第二組' },
      ];
      render({ items, width: 900 });
      const t = tabs()[0];
      const s = getComputedStyle(t);
      expect(s.paddingLeft).withContext('左內距跟右內距一樣').toBe(s.paddingRight);
      const tag = box(t.querySelector('app-label')!);
      const label = box(t.querySelector('.tabs__label')!);
      const r = box(t);
      expect(Math.abs((tag.left + label.right) / 2 - (r.left + r.right) / 2)).withContext('標籤＋名稱置中').toBeLessThan(1);
      expect(tag.left - r.left).withContext('標籤不貼左緣').toBeGreaterThan(20);
    });

    it('選中＋全圓角前置標籤拿到鍵盤焦點：框畫在頁籤外面，不改變平分的寬度', () => {
      const items: TabItem[] = [
        { value: 'a', label: '第一組', prefixTags: [{ text: '10000001', color: 'White', shape: 'round' }] },
        { value: 'b', label: '第二組', prefixTags: [{ text: '10000002', color: 'White', shape: 'round' }] },
        { value: 'c', label: '第三組' },
      ];
      render({ items, width: 900 });
      const before = widths();
      tabs()[0].focus();
      expect(parseFloat(getComputedStyle(tabs()[0]).outlineOffset)).withContext('框在頁籤外面').toBeGreaterThan(0);
      const after = widths();
      after.forEach((w, i) => expect(Math.abs(w - before[i])).withContext(`第 ${i + 1} 顆`).toBeLessThan(0.01));
      expect(Math.max(...after) - Math.min(...after)).toBeLessThan(0.5);
    });

    it('最長的名稱放不下時照內容寬，其他平分剩下的', () => {
      const items: TabItem[] = [
        { value: 'a', label: '十二個字的很長很長的名稱' },
        { value: 'b', label: '北區' },
        { value: 'c', label: '南區' },
      ];
      const natural = contentWidths({ items });
      render({ items, width: Math.ceil(natural[0] * 2) });
      const w = widths();
      expect(w[0]).toBeGreaterThan(natural[0] - 0.5);
      expect(Math.abs(w[1] - w[2])).toBeLessThan(0.5);
      expect(w[1]).toBeLessThan(w[0]);
    });

    it('底線外觀：一樣寬；尾端的自訂內容貼著元件右緣', () => {
      render({ appearance: 'underline', trailing: true });
      const w = widths();
      expect(Math.max(...w) - Math.min(...w)).toBeLessThan(0.5);
      expect(w[0]).toBeGreaterThan(100);
      expect(box(tray()).right - box(el.querySelector('.tabs__end')!).right).toBeLessThan(0.5);
    });
  });

  describe('layout="equal" 放進各種外層（第 1 輪審查）', () => {
    let cf: ComponentFixture<ContainerHostComponent> | undefined;
    const mount = (mode: ContainerHostComponent['mode']) => {
      cf = TestBed.createComponent(ContainerHostComponent);
      cf.componentInstance.mode = mode;
      const root: HTMLElement = cf.nativeElement;
      root.style.display = 'block';
      root.style.fontSize = '14px';
      document.body.appendChild(root);
      cf.detectChanges();
      const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
      return { outer: q('.outer'), appTabs: q('app-tabs'), tray: q('.tabs'), sib: q('.sib'), content: q('.content') };
    };
    afterEach(() => {
      const root = cf?.nativeElement as HTMLElement | undefined;
      cf?.destroy();
      cf = undefined;
      root?.remove();
    });

    it('上下排的 flex 外層（固定高、下面的內容區 flex: 1）：元件高度照自己、寬度撐滿', () => {
      const { appTabs, tray, content } = mount('column');
      expect(Math.abs(box(appTabs).height - box(tray).height)).withContext(`元件 ${box(appTabs).height}px、托盤 ${box(tray).height}px`).toBeLessThan(1);
      expect(Math.abs(box(content).top - box(appTabs).bottom)).withContext('內容區緊接在頁籤下面').toBeLessThan(0.5);
      expect(box(tray).width).toBeCloseTo(600, 0);
    });

    it('上下排、外層 align-items: center，使用端給 align-self: stretch：寬度撐滿、高度照自己', () => {
      const { appTabs, tray } = mount('column-center');
      expect(box(tray).width).toBeCloseTo(600, 0);
      expect(Math.abs(box(appTabs).height - box(tray).height)).toBeLessThan(1);
    });

    it('上下排的外層和元件中間隔一層 display: contents：高度照自己', () => {
      const { appTabs, tray } = mount('contents');
      expect(Math.abs(box(appTabs).height - box(tray).height)).withContext(`元件 ${box(appTabs).height}px、托盤 ${box(tray).height}px`).toBeLessThan(1);
      expect(box(tray).width).toBeCloseTo(600, 0);
    });

    it('左右排、使用端給 flex: 1 1 0：同一排的按鈕照內容寬，元件佔剩下的寬度', () => {
      const { outer, tray, sib } = mount('row');
      expect(Math.abs(box(sib).width - maxContentWidth(sib))).withContext('按鈕沒被擠窄').toBeLessThan(0.5);
      expect(Math.abs(box(tray).width - (box(outer).width - 8 - box(sib).width))).withContext('托盤＝整列－間距－按鈕').toBeLessThan(0.5);
    });

    it('可換行的列、使用端給 flex: 1 1 0：元件和按鈕在同一行', () => {
      const { appTabs, sib } = mount('wrap');
      expect(box(sib).top).withContext('同一行').toBeLessThan(box(appTabs).bottom);
      expect(Math.abs(box(sib).width - maxContentWidth(sib))).toBeLessThan(0.5);
    });

    it('一般的 block 外層、元件左右各 24px 外距：撐滿外層的內容寬，不凸出去', () => {
      const { outer, appTabs, tray } = mount('block');
      expect(box(appTabs).left - box(outer).left).toBeCloseTo(24, 0);
      expect(box(outer).right - box(appTabs).right).withContext('右邊也留 24px').toBeCloseTo(24, 0);
      expect(box(tray).width).toBeCloseTo(552, 0);
    });

    it('grid 外層（1fr＋按鈕）：元件撐滿自己那一格', () => {
      const { outer, tray, sib } = mount('grid');
      expect(Math.abs(box(tray).width - (box(outer).width - 8 - box(sib).width))).toBeLessThan(0.5);
    });
  });

  describe('layout="equal" 放不下時（第 1 輪審查）', () => {
    it('contentWidth 那顆放不下時照樣照內容寬，其他不小於內容寬，頁籤列可以左右捲', async () => {
      const items: TabItem[] = Array.from({ length: 6 }, (_, i) => ({ value: i, label: `第 ${i + 1} 組資料`, contentWidth: i === 0 }));
      const natural = contentWidths({ items });
      render({ items, value: 0, width: 300 });
      await raf();
      const w = widths();
      expect(Math.abs(w[0] - natural[0])).withContext('contentWidth 那顆').toBeLessThan(0.5);
      w.forEach((n, i) => expect(n).withContext(`第 ${i + 1} 顆`).toBeGreaterThan(natural[i] - 0.5));
      expect(list().classList.contains('is-more-r')).toBeTrue();
    });

    it('剛好放得下時才打開某顆的分隔線：頁籤大小都沒變，也要重新判斷、出現右側漸淡和箭頭', async () => {
      const items: TabItem[] = [
        { value: 'a', label: '全部' },
        { value: 'b', label: '北區資料' },
        { value: 'c', label: '中區資料' },
      ];
      render({ items, layout: 'content', width: 2000 });
      const natural = box(tray()).width;
      // 平分時托盤＝外框；外框剛好等於內容寬，每顆頁籤都停在內容寬，沒有多的寬度可以讓出來
      render({ items, width: natural });
      await raf();
      await raf();
      expect(list().classList.contains('is-more-r')).withContext('一開始放得下').toBeFalse();
      const before = widths();
      host.items = items.map((t, i) => (i === 0 ? { ...t, dividerAfter: true } : t));
      fixture!.detectChanges();
      await raf();
      await raf();
      widths().forEach((w, i) => expect(Math.abs(w - before[i])).withContext(`第 ${i + 1} 顆大小沒變`).toBeLessThan(0.01));
      expect(list().scrollWidth).withContext('多了分隔線，放不下了').toBeGreaterThan(list().clientWidth + 1);
      expect(list().classList.contains('is-more-r')).withContext('右側漸淡').toBeTrue();
      expect(el.querySelector('.tabs__arrow.is-on')).withContext('右側箭頭').not.toBeNull();
    });

    it('contentWidth 那顆的全圓角前置標籤照舊貼左緣（左內距比右內距小）', () => {
      render({
        items: [
          { value: 'a', label: '全部', prefixTags: [{ text: '10000001', color: 'White', shape: 'round' }], contentWidth: true, dividerAfter: true },
          { value: 'b', label: '北區', prefixTags: [{ text: '10000002', color: 'White', shape: 'round' }] },
        ],
        width: 900,
      });
      const [first, second] = tabs().map(t => getComputedStyle(t));
      expect(parseFloat(first.paddingLeft)).withContext('contentWidth 那顆').toBeLessThan(parseFloat(first.paddingRight));
      expect(second.paddingLeft).withContext('平分的那顆').toBe(second.paddingRight);
    });
  });

  describe('分隔線 dividerAfter', () => {
    const grouped = (): TabItem[] => [
      { value: 'a', label: '全部', dividerAfter: true },
      { value: 'b', label: '北區' },
      { value: 'c', label: '中區' },
    ];

    it('第一顆後面有一條線：在兩顆中間、離兩邊各 6px、寬 1px、跟頁籤一樣高', () => {
      render({ items: grouped() });
      expect(dividers().length).toBe(1);
      const [t0, t1] = tabs().map(box);
      const d = box(dividers()[0]);
      expect(d.left - t0.right).withContext('離前一顆').toBeCloseTo(6, 0);
      expect(t1.left - d.right).withContext('離後一顆').toBeCloseTo(6, 0);
      expect(d.width).toBeCloseTo(1, 1);
      expect(d.height).withContext('膠囊外觀：線跟頁籤一樣高').toBeCloseTo(t0.height, 0);
    });

    it('線用邊框畫（強制色彩模式會換成系統的線條色），顏色是 #D3D3D3', () => {
      render({ items: grouped() });
      const s = getComputedStyle(dividers()[0]);
      expect(s.borderLeftWidth).toBe('1px');
      expect(s.borderLeftStyle).toBe('solid');
      expect(s.borderLeftColor).toBe('rgb(211, 211, 211)');
      expect(s.backgroundColor).withContext('不用背景色畫').toBe('rgba(0, 0, 0, 0)');
    });

    it('線不是頁籤：aria-hidden、沒有 role、不能聚焦；頁籤列裡除了頁籤都是 aria-hidden', () => {
      render({ items: grouped() });
      const d = dividers()[0];
      expect(d.getAttribute('aria-hidden')).toBe('true');
      expect(d.hasAttribute('role')).toBeFalse();
      expect(d.hasAttribute('tabindex')).toBeFalse();
      expect(d.tabIndex).toBe(-1);
      for (const child of Array.from(list().children)) {
        if (child.getAttribute('role') === 'tab') continue;
        expect(child.getAttribute('aria-hidden')).withContext(`頁籤列裡的 ${child.className}`).toBe('true');
      }
      expect(tabs().filter(t => t.tabIndex === 0).length).withContext('Tab 順序只有一個停點').toBe(1);
    });

    it('方向鍵不停在線上：第一顆按右鍵到第二顆，再按左鍵回第一顆；End、Home 照常', () => {
      render({ items: grouped() });
      tabs()[0].focus();
      send(tabs()[0], 'ArrowRight');
      expect(document.activeElement).toBe(tabs()[1]);
      expect(host.value).toBe('b');
      send(tabs()[1], 'ArrowLeft');
      expect(document.activeElement).toBe(tabs()[0]);
      expect(host.value).toBe('a');
      send(tabs()[0], 'End');
      expect(document.activeElement).toBe(tabs()[2]);
      send(tabs()[2], 'Home');
      expect(document.activeElement).toBe(tabs()[0]);
    });

    it('點線：選中不變', () => {
      render({ items: grouped(), value: 'b' });
      el.scrollIntoView({ block: 'center' });
      const d = box(dividers()[0]);
      const hit = document.elementFromPoint(d.left + d.width / 2, d.top + d.height / 2) as HTMLElement;
      expect(hit).withContext('點到的是分隔線').toBe(dividers()[0]);
      hit.click();
      fixture!.detectChanges();
      expect(host.changes).toEqual([]);
      expect(host.value).toBe('b');
    });

    it('選中＋全圓角前置標籤的焦點框畫在頁籤外面：不碰到分隔線', () => {
      render({
        items: [
          { value: 'a', label: '全部', prefixTags: [{ text: '10000001', color: 'White', shape: 'round' }], dividerAfter: true },
          { value: 'b', label: '北區' },
        ],
        value: 'a',
      });
      const t = tabs()[0];
      t.focus();
      const s = getComputedStyle(t);
      const reach = parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth);
      expect(reach).withContext('框伸出頁籤（b5 #127 第 1 輪）').toBeGreaterThan(0);
      expect(box(t).right + reach).withContext('框的外緣在線的左邊').toBeLessThan(box(dividers()[0]).left);
    });

    it('預設寬度（不平分）加分隔線：一樣畫在兩顆中間、離兩邊各 6px，托盤照內容寬', () => {
      render({ items: grouped(), layout: 'content', width: 600 });
      expect(dividers().length).toBe(1);
      const d = box(dividers()[0]);
      expect(d.left - box(tabs()[0]).right).toBeCloseTo(6, 0);
      expect(box(tabs()[1]).left - d.right).toBeCloseTo(6, 0);
      expect(box(tray()).width).withContext('不撐滿').toBeLessThan(400);
      expect(el.querySelector('.tabs--equal')).toBeNull();
    });

    it('最後一顆設了不畫', () => {
      render({ items: [{ value: 'a', label: '全部' }, { value: 'b', label: '北區', dividerAfter: true }] });
      expect(dividers().length).toBe(0);
    });

    it('停用的頁籤後面照畫，線不變淡', () => {
      render({ items: [{ value: 'a', label: '全部', disabled: true, dividerAfter: true }, { value: 'b', label: '北區' }], value: 'b' });
      expect(dividers().length).toBe(1);
      expect(getComputedStyle(dividers()[0]).opacity).toBe('1');
      expect(getComputedStyle(dividers()[0]).borderLeftColor).toBe('rgb(211, 211, 211)');
    });

    it('中間某顆後面、連續兩顆都設：各畫一條，位置在設定的那顆後面', () => {
      render({
        items: [
          { value: 'a', label: '全部' },
          { value: 'b', label: '北區', dividerAfter: true },
          { value: 'c', label: '中區', dividerAfter: true },
          { value: 'd', label: '南區' },
        ],
      });
      expect(dividers().length).toBe(2);
      const order = Array.from(list().children).map(c => (c.getAttribute('role') === 'tab' ? c.textContent!.trim() : '|'));
      expect(order).toEqual(['全部', '北區', '|', '中區', '|', '南區']);
    });

    it('底線外觀：線上下各離頁籤 8px，不碰到底下的灰線', () => {
      render({ items: grouped(), appearance: 'underline' });
      const t0 = box(tabs()[0]);
      const d = box(dividers()[0]);
      expect(d.top - t0.top).toBeCloseTo(8, 0);
      expect(t0.bottom - d.bottom).toBeCloseTo(8, 0);
      expect(d.left - t0.right).toBeCloseTo(6, 0);
    });

    it('平分時加分隔線：第一顆照內容寬，後面平分；線離兩邊照樣 6px', () => {
      const items: TabItem[] = [
        { value: 'a', label: '全部', contentWidth: true, dividerAfter: true },
        { value: 'b', label: '北區' },
        { value: 'c', label: '中區' },
      ];
      const natural = contentWidths({ items });
      render({ items });
      const w = widths();
      expect(Math.abs(w[0] - natural[0])).toBeLessThan(0.5);
      expect(Math.abs(w[1] - w[2])).toBeLessThan(0.5);
      const d = box(dividers()[0]);
      expect(d.left - box(tabs()[0]).right).toBeCloseTo(6, 0);
      expect(box(tabs()[1]).left - d.right).toBeCloseTo(6, 0);
    });
  });
});
