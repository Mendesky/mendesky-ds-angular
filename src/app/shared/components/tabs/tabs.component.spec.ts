import { ApplicationRef, Component } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { TabItem, TabsAppearance, TabsComponent } from './tabs.component';
import { finishAnimations } from '../../testing/animations';

/**
 * app-tabs 契約（2026-11-09）：
 * - 頁籤列 role="tablist"＋aria-label；每個頁籤是 span role="tab"（2026-12-28 從原生 button 改，讓選中的字可以反白），aria-selected 標出選中。
 * - roving tabindex：只有選中的頁籤（沒選中時是第一個沒停用的）tabindex=0，其他 -1。
 * - 左右方向鍵移到前後一個沒停用的頁籤並選中，頭尾繞回；Home、End 到第一個、最後一個沒停用的。
 * - 點擊選中；點已選中的、點停用的不發 valueChange。停用用 aria-disabled，不用原生 disabled。
 * - 狀態標記：紅色圖示（aria-hidden），label 用看不見的文字接在名稱後面，報讀軟體一起念；滑過顯示 label。
 * - panelId：每個頁籤 aria-controls 指向它；selectedTabId 是選中頁籤的 id。
 * - 投影內容放在 tablist 外面。
 * 全部從真的 DOM 查，不看元件內部狀態。
 */
@Component({
  standalone: true,
  imports: [TabsComponent],
  template: `
    <app-tabs #t ariaLabel="資料分組" [panelId]="panelId" [items]="items" [value]="value" [appearance]="appearance"
      (valueChange)="value = $event; changes.push($event)">
      <button type="button" data-testid="add">新增一組</button>
    </app-tabs>
    <div id="panel" role="tabpanel" [attr.aria-labelledby]="t.selectedTabId"></div>
  `,
})
class HostComponent {
  items: TabItem[] = [
    { value: 'a', label: '第一組' },
    { value: 'b', label: '第二組', status: { label: '需處理' } },
    { value: 'c', label: '第三組', disabled: true },
    { value: 'd', label: '第四組' },
  ];
  value: string | number | null = 'a';
  panelId = 'panel';
  appearance: TabsAppearance = 'underline';
  changes: Array<string | number> = [];
}

describe('TabsComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let el: HTMLElement;

  const tabs = () => Array.from(el.querySelectorAll<HTMLElement>('[role="tab"]'));
  const key = (target: HTMLElement, k: string) => {
    const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
    target.dispatchEvent(ev);
    fixture.detectChanges();
    return ev;
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
    document.body.appendChild(el);
    fixture.detectChanges();
  });

  afterEach(() => {
    el.remove();
    document.querySelectorAll('app-tooltip-portal').forEach(n => n.remove());
  });

  it('頁籤列是 tablist，有名稱；每個頁籤是 role="tab" 的 span（不是原生 button：按鈕裡的字 Safari 不讓人反白）', () => {
    const list = el.querySelector('[role="tablist"]')!;
    expect(list.getAttribute('aria-label')).toBe('資料分組');
    expect(tabs().length).toBe(4);
    expect(el.querySelector('.tabs__list button')).withContext('頁籤列裡沒有原生 button').toBeNull();
    tabs().forEach(t => {
      expect(t.tagName).toBe('SPAN');
      expect(t.hasAttribute('type')).toBeFalse();
    });
  });

  it('aria-selected 只標在選中的頁籤，選中的有選中樣式', () => {
    expect(tabs().map(t => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false']);
    expect(tabs()[0].classList).toContain('tabs__tab--selected');
    expect(getComputedStyle(tabs()[0]).fontWeight).toBe('600');
  });

  it('文字顏色在白底上都看得清楚：未選中灰、選中深藍，底線跟選中的字同色', () => {
    // 2026-11-09 定案：字色對白底對比要到 4.5；選中的字和底線用同一個深藍，不要一個頁籤兩種藍
    expect(getComputedStyle(tabs()[1]).color).toBe('rgb(104, 104, 104)');
    expect(getComputedStyle(tabs()[0]).color).toBe('rgb(26, 100, 137)');
    expect(getComputedStyle(tabs()[0]).boxShadow).toContain('rgb(26, 100, 137)');
  });

  it('停用的頁籤帶狀態標記時，標記跟停用的文字一樣是灰色；沒停用的標記維持紅色', () => {
    // 2026-11-09 定案：停用代表不能操作，不用紅色催人處理
    host.items = [
      { value: 'a', label: '第一組' },
      { value: 'b', label: '第二組', status: { label: '需處理' } },
      { value: 'c', label: '第三組', disabled: true, status: { label: '需處理' } },
    ];
    fixture.detectChanges();
    const mark = (i: number) => getComputedStyle(tabs()[i].querySelector('.tabs__status') as HTMLElement).color;
    expect(mark(2)).toBe(getComputedStyle(tabs()[2]).color);
    expect(mark(2)).not.toBe('rgb(201, 72, 72)');
    expect(mark(1)).toBe('rgb(201, 72, 72)');
  });

  it('roving tabindex：只有選中的頁籤在 Tab 順序裡', () => {
    expect(tabs().map(t => t.tabIndex)).toEqual([0, -1, -1, -1]);
    host.value = 'd';
    fixture.detectChanges();
    expect(tabs().map(t => t.tabIndex)).toEqual([-1, -1, -1, 0]);
  });

  it('都沒選中時，第一個沒停用的頁籤在 Tab 順序裡', () => {
    host.value = null;
    host.items = [{ value: 'x', label: '停用', disabled: true }, ...host.items];
    fixture.detectChanges();
    expect(tabs().map(t => t.tabIndex)).toEqual([-1, 0, -1, -1, -1]);
  });

  it('點另一個頁籤發 valueChange 並選中；點已選中的不發', () => {
    tabs()[1].click();
    fixture.detectChanges();
    expect(host.changes).toEqual(['b']);
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    tabs()[1].click();
    fixture.detectChanges();
    expect(host.changes).toEqual(['b']);
  });

  it('停用的頁籤：aria-disabled、沒有原生 disabled，點了不發', () => {
    const off = tabs()[2];
    expect(off.getAttribute('aria-disabled')).toBe('true');
    expect(off.hasAttribute('disabled')).toBeFalse();
    off.click();
    fixture.detectChanges();
    expect(host.changes).toEqual([]);
  });

  it('狀態標記：紅色圖示不念，label 接在名稱後面念', () => {
    const t = tabs()[1];
    const icon = t.querySelector('.tabs__status')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(icon).color).toBe('rgb(201, 72, 72)');
    const sr = t.querySelector('.tabs__sr') as HTMLElement;
    expect(sr.textContent).toContain('需處理');
    expect(sr.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    // 名稱：可見文字＋看不見的狀態文字（圖示 aria-hidden 不算）
    const name = Array.from(t.childNodes)
      .filter(n => n.nodeType !== Node.COMMENT_NODE)
      .filter(n => !(n instanceof HTMLElement && n.getAttribute('aria-hidden') === 'true'))
      .map(n => n.textContent ?? '').join('').replace(/\s+/g, '');
    expect(name).toBe('第二組，需處理');
    expect(tabs()[0].querySelector('.tabs__status')).toBeNull();
  });

  it('狀態標記：滑過圖示顯示 status 的 label', fakeAsync(() => {
    const icon = tabs()[1].querySelector('.tabs__status') as HTMLElement;
    icon.dispatchEvent(new Event('mouseenter'));
    tick(300);
    TestBed.inject(ApplicationRef).tick();
    const tip = document.querySelector('app-tooltip-portal .tooltip__text') as HTMLElement | null;
    expect(tip?.textContent?.trim()).toBe('需處理');
    icon.dispatchEvent(new Event('mouseleave'));
    flush();
  }));

  it('panelId：每個頁籤 aria-controls 指向它；selectedTabId 是選中頁籤的 id', () => {
    tabs().forEach(t => expect(t.getAttribute('aria-controls')).toBe('panel'));
    const panel = el.querySelector('#panel')!;
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[0].id);
    tabs()[3].click();
    fixture.detectChanges();
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[3].id);
    host.panelId = '';
    fixture.detectChanges();
    expect(tabs()[0].hasAttribute('aria-controls')).toBeFalse();
  });

  it('頁籤 id 在同一頁的兩個元件之間不重複', () => {
    const other = TestBed.createComponent(HostComponent);
    other.detectChanges();
    const ids = new Set([...tabs(), ...Array.from(other.nativeElement.querySelectorAll('[role="tab"]') as NodeListOf<HTMLElement>)].map(t => t.id));
    expect(ids.size).toBe(8);
  });

  it('投影的內容在 tablist 外面、最後一個頁籤右邊', () => {
    const add = el.querySelector('[data-testid="add"]') as HTMLElement;
    expect(add.closest('[role="tablist"]')).toBeNull();
    expect(add.getBoundingClientRect().left).toBeGreaterThanOrEqual(tabs()[3].getBoundingClientRect().right);
  });

  it('沒投影內容時，尾端外框不佔位', () => {
    @Component({
      standalone: true,
      imports: [TabsComponent],
      template: `<app-tabs ariaLabel="分組" [items]="items" value="a"></app-tabs>`,
    })
    class BareHost { items: TabItem[] = [{ value: 'a', label: '第一組' }]; }
    const bare = TestBed.createComponent(BareHost);
    document.body.appendChild(bare.nativeElement);
    bare.detectChanges();
    const end = bare.nativeElement.querySelector('.tabs__end') as HTMLElement;
    expect(getComputedStyle(end).display).toBe('none');
    bare.nativeElement.remove();
  });

  it('尾端放比頁籤高的內容時，選中的深藍線還是貼在灰線上', () => {
    // 尾端放 M、L 尺寸的按鈕時，頁籤列會比頁籤高；頁籤要撐滿整列，底線才會對齊
    @Component({
      standalone: true,
      imports: [TabsComponent],
      template: `<app-tabs ariaLabel="分組" [items]="items" value="a">
        <button type="button" style="height: 48px">新增一組</button>
      </app-tabs>`,
    })
    class TallHost { items: TabItem[] = [{ value: 'a', label: '第一組' }, { value: 'b', label: '第二組' }]; }
    const tall = TestBed.createComponent(TallHost);
    document.body.appendChild(tall.nativeElement);
    tall.detectChanges();
    const bar = (tall.nativeElement.querySelector('.tabs') as HTMLElement).getBoundingClientRect();
    const selected = tall.nativeElement.querySelector('.tabs__tab--selected') as HTMLElement;
    const label = (selected.querySelector('.tabs__label') as HTMLElement).getBoundingClientRect();
    expect(bar.height).toBeGreaterThanOrEqual(48);
    expect(Math.abs(bar.bottom - selected.getBoundingClientRect().bottom)).toBeLessThan(0.5);
    // 文字仍在整列的垂直中間
    expect(Math.abs((label.top + label.bottom) / 2 - (bar.top + bar.bottom) / 2)).toBeLessThan(1);
    tall.nativeElement.remove();
  });

  // 鍵盤、捲動的行為兩種外觀共用同一份邏輯，兩種外觀各跑一次（2026-12-22 DS-10 膠囊外觀）
  for (const appearance of ['underline', 'pill'] as const) {
    describe(`鍵盤與捲動（${appearance}）`, () => {
      beforeEach(() => {
        host.appearance = appearance;
        fixture.detectChanges();
      });

      it('右方向鍵：移到下一個並選中，跳過停用，最後一個繞回第一個', () => {
        tabs()[0].focus();
        const ev = key(tabs()[0], 'ArrowRight');
        expect(ev.defaultPrevented).toBeTrue();
        expect(document.activeElement).toBe(tabs()[1]);
        expect(host.changes).toEqual(['b']);
        key(tabs()[1], 'ArrowRight');
        expect(document.activeElement).toBe(tabs()[3]);
        expect(host.changes).toEqual(['b', 'd']);
        key(tabs()[3], 'ArrowRight');
        expect(document.activeElement).toBe(tabs()[0]);
        expect(host.changes).toEqual(['b', 'd', 'a']);
      });

      it('左方向鍵：第一個繞到最後一個；Home、End 到頭尾沒停用的頁籤', () => {
        tabs()[0].focus();
        key(tabs()[0], 'ArrowLeft');
        expect(document.activeElement).toBe(tabs()[3]);
        expect(host.value).toBe('d');
        key(tabs()[3], 'Home');
        expect(document.activeElement).toBe(tabs()[0]);
        expect(host.value).toBe('a');
        key(tabs()[0], 'End');
        expect(document.activeElement).toBe(tabs()[3]);
        expect(host.value).toBe('d');
      });

      it('左方向鍵也跳過停用的頁籤', () => {
        host.value = 'd';
        fixture.detectChanges();
        tabs()[3].focus();
        key(tabs()[3], 'ArrowLeft');
        expect(document.activeElement).toBe(tabs()[1]);
        expect(host.value).toBe('b');
      });

      it('第一個、最後一個停用時，Home、End 停在最靠近頭尾的沒停用頁籤', () => {
        host.items = [
          { value: 'x', label: '停用的頭', disabled: true },
          { value: 'a', label: '第一組' },
          { value: 'b', label: '第二組' },
          { value: 'y', label: '停用的尾', disabled: true },
        ];
        host.value = 'a';
        fixture.detectChanges();
        tabs()[1].focus();
        key(tabs()[1], 'End');
        expect(document.activeElement).toBe(tabs()[2]);
        expect(host.value).toBe('b');
        key(tabs()[2], 'Home');
        expect(document.activeElement).toBe(tabs()[1]);
        expect(host.value).toBe('a');
      });

      it('其他按鍵不處理，也不擋預設行為', () => {
        const ev = key(tabs()[0], 'ArrowDown');
        expect(ev.defaultPrevented).toBeFalse();
        expect(host.changes).toEqual([]);
      });

      it('放不下時頁籤列左右捲動、不換行；鍵盤移到的頁籤捲進看得到的範圍', () => {
        host.items = Array.from({ length: 12 }, (_, i) => ({ value: i, label: `第 ${i + 1} 組` }));
        host.value = 0;
        el.style.width = '240px';
        el.style.display = 'block';
        fixture.detectChanges();
        const list = el.querySelector('.tabs__list') as HTMLElement;
        expect(list.scrollWidth).toBeGreaterThan(list.clientWidth);
        const tops = new Set(tabs().map(t => Math.round(t.getBoundingClientRect().top)));
        expect(tops.size).toBe(1);
        tabs()[0].focus();
        key(tabs()[0], 'End');
        const last = tabs()[11].getBoundingClientRect();
        const box = list.getBoundingClientRect();
        expect(last.right).toBeLessThanOrEqual(box.right + 1);
      });

      // 2026-11-09：選中的頁籤由使用端改 value（例如新增一組後選中它）時，原本不會捲進畫面，捲軸又藏起來，使用者看不到新選中的頁籤
      describe('選中的頁籤改變時捲進看得到的範圍', () => {
        const many = (n: number) => Array.from({ length: n }, (_, i) => ({ value: i, label: `第 ${i + 1} 組` }));
        const list = (root: HTMLElement = el) => root.querySelector('.tabs__list') as HTMLElement;
        const inView = (tab: HTMLElement, root: HTMLElement = el) => {
          const r = tab.getBoundingClientRect();
          const box = list(root).getBoundingClientRect();
          return r.left >= box.left - 1 && r.right <= box.right + 1;
        };
        const narrow = (n: number, value: number) => {
          host.items = many(n);
          host.value = value;
          el.style.width = '240px';
          el.style.display = 'block';
          fixture.detectChanges();
        };

        it('使用端加一個頁籤並選中它（例如「新增一組」）：頁籤列捲到看得見新頁籤', () => {
          narrow(12, 0);
          expect(list().scrollLeft).toBe(0);
          host.items = many(13);
          host.value = 12;
          fixture.detectChanges();
          expect(inView(tabs()[12])).withContext('新頁籤在看得到的範圍').toBeTrue();
        });

        it('使用端把 value 改回前面看不到的頁籤：頁籤列捲回去', () => {
          narrow(12, 11);
          expect(inView(tabs()[11])).toBeTrue();
          host.value = 0;
          fixture.detectChanges();
          expect(inView(tabs()[0])).toBeTrue();
        });

        it('第一次畫出來時選中的就在後面：直接捲到看得見它', () => {
          const f = TestBed.createComponent(HostComponent);
          const root: HTMLElement = f.nativeElement;
          root.style.width = '240px';
          root.style.display = 'block';
          document.body.appendChild(root);
          f.componentInstance.items = many(12);
          f.componentInstance.value = 10;
          f.componentInstance.appearance = appearance;
          f.detectChanges();
          const tab = root.querySelectorAll<HTMLElement>('[role="tab"]')[10];
          expect(inView(tab, root)).toBeTrue();
          root.remove();
        });

        it('選中的沒變、只換了 items（例如改名）：不把使用者自己捲的位置拉回去', () => {
          narrow(12, 0);
          list().scrollLeft = list().scrollWidth;
          const scrolled = list().scrollLeft;
          expect(scrolled).toBeGreaterThan(0);
          host.items = host.items.map((t, i) => (i === 5 ? { ...t, label: '改過的名稱' } : t));
          fixture.detectChanges();
          expect(list().scrollLeft).toBe(scrolled);
        });

        it('點看得到一半的頁籤：捲到整個看得到', () => {
          narrow(12, 0);
          const partly = tabs().find(t => {
            const r = t.getBoundingClientRect();
            const box = list().getBoundingClientRect();
            return r.left < box.right && r.right > box.right + 1;
          })!;
          expect(partly).withContext('有一個被右邊切到的頁籤').toBeDefined();
          partly.click();
          fixture.detectChanges();
          expect(inView(partly)).toBeTrue();
        });
      });
    });
  }

  // 2026-12-22 DS-10 膠囊外觀（plan 定案：選中深灰 #686868、陰影修法 A、頁籤裡放小標籤）。
  // 滑過、強制色彩、減少動態在 Karma 裡觸發不了，查樣式規則本身：只算選擇器含 tabs--pill、而且套得到那個元素的規則
  describe('膠囊外觀', () => {
    const tray = () => el.querySelector('.tabs') as HTMLElement;
    const list = () => el.querySelector('.tabs__list') as HTMLElement;
    const css = (n: Element) => getComputedStyle(n);
    /** 選擇器含 tabs--pill、拿掉 pseudo 後套得到 target 的規則；media 給了就只看那個 @media 裡的 */
    const pillRules = (target: Element, pseudo: string, media?: string): CSSStyleRule[] => {
      const out: CSSStyleRule[] = [];
      const walk = (rules: CSSRuleList, inMedia: string) => {
        for (const r of Array.from(rules)) {
          if (r instanceof CSSMediaRule) walk(r.cssRules, r.conditionText);
          else if (r instanceof CSSStyleRule) {
            const hit = r.selectorText.split(',').some(sel =>
              sel.includes('tabs--pill') && (!pseudo || sel.includes(pseudo)) && target.matches(pseudo ? sel.split(pseudo).join('') : sel));
            const mediaOk = media === undefined ? inMedia === '' : inMedia.includes(media);
            if (hit && mediaOk) out.push(r);
          }
        }
      };
      for (const sheet of Array.from(document.styleSheets)) {
        try { walk(sheet.cssRules, ''); } catch { /* 跨網域的樣式表讀不到，跳過 */ }
      }
      return out;
    };

    // 一開始就畫成膠囊：先畫底線再切過來的話，150ms 的轉場還沒跑完，量到的是切換前的顏色
    beforeEach(() => {
      fixture.destroy();
      el.remove();
      fixture = TestBed.createComponent(HostComponent);
      host = fixture.componentInstance;
      el = fixture.nativeElement;
      host.appearance = 'pill';
      el.style.display = 'block';
      el.style.fontSize = '14px'; // 平台頁面的字級
      document.body.appendChild(el);
      fixture.detectChanges();
    });

    it('預設（不寫 appearance）還是底線：沒有托盤、有灰色底線', () => {
      @Component({
        standalone: true,
        imports: [TabsComponent],
        template: `<app-tabs ariaLabel="分組" [items]="items" value="a"></app-tabs>`,
      })
      class DefaultHost { items: TabItem[] = [{ value: 'a', label: '第一組' }]; }
      const f = TestBed.createComponent(DefaultHost);
      document.body.appendChild(f.nativeElement);
      f.detectChanges();
      const bar = f.nativeElement.querySelector('.tabs') as HTMLElement;
      expect(bar.classList).not.toContain('tabs--pill');
      expect(css(bar).borderTopLeftRadius).toBe('0px');
      expect(css(bar).boxShadow).toContain('inset');
      f.nativeElement.remove();
    });

    it('托盤：半透明白底、白框、全圓角、陰影，沒有底線；選中的頁籤也沒有底線', () => {
      const s = css(tray());
      expect(tray().classList).toContain('tabs--pill');
      expect(s.backgroundColor).toBe('rgba(255, 255, 255, 0.1)');
      expect(s.borderTopWidth).toBe('1px');
      expect(s.borderTopColor).toBe('rgb(255, 255, 255)');
      expect(s.borderTopLeftRadius).toBe('50px');
      expect(s.boxShadow).toBe('rgba(0, 0, 0, 0.25) 0px 12px 20px -6px');
      expect(css(tabs()[0]).boxShadow).toBe('none');
    });

    it('選中深灰 #686868 底、白字；字重跟未選中一樣（不讓寬度跳動）；未選中灰字、透明底；停用灰字', () => {
      expect(css(tabs()[0]).backgroundColor).toBe('rgb(104, 104, 104)');
      expect(css(tabs()[0]).color).toBe('rgb(255, 255, 255)');
      expect(css(tabs()[0]).fontWeight).toBe('500');
      expect(css(tabs()[1]).fontWeight).toBe('500');
      expect(css(tabs()[1]).color).toBe('rgb(104, 104, 104)');
      expect(css(tabs()[1]).backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(css(tabs()[2]).color).toBe('rgb(147, 147, 147)');
      expect(css(tabs()[0]).borderTopLeftRadius).toBe('99px');
      expect(tabs()[0].getBoundingClientRect().height).toBeGreaterThanOrEqual(28);
    });

    it('狀態標記：未選中紅色；選中改白（紅在深灰上只有 1.20:1）；停用跟文字一樣灰', () => {
      host.items = [
        { value: 'a', label: '第一組', status: { label: '需處理' } },
        { value: 'b', label: '第二組', status: { label: '需處理' } },
        { value: 'c', label: '第三組', disabled: true, status: { label: '需處理' } },
      ];
      fixture.detectChanges();
      const mark = (i: number) => css(tabs()[i].querySelector('.tabs__status') as HTMLElement).color;
      expect(mark(0)).toBe('rgb(255, 255, 255)');
      expect(mark(1)).toBe('rgb(201, 72, 72)');
      expect(mark(2)).toBe(css(tabs()[2]).color);
    });

    it('滑過（未選中、沒停用）：字深一階 #535353、白色半透明底、白框、小陰影；選中、停用的不套', () => {
      const hover = pillRules(tabs()[1], ':hover');
      expect(hover.length).withContext('有套到未選中頁籤的膠囊 :hover 規則').toBeGreaterThan(0);
      const decl = (prop: string) => hover.map(r => r.style.getPropertyValue(prop)).filter(Boolean).pop() ?? '';
      expect(decl('color')).toContain('#535353');
      expect(decl('background-color') || decl('background')).toBe('var(--tabs-tray-hover)');
      expect(css(tabs()[1]).getPropertyValue('--tabs-tray-hover').trim()).toBe('rgba(255, 255, 255, 0.3)');
      expect(decl('border-top-color') || decl('border-color')).toContain('#ffffff');
      expect(decl('box-shadow')).toBe('rgba(0, 0, 0, 0.25) 0px 2px 8px');
      expect(pillRules(tabs()[0], ':hover').length).withContext('選中的不套滑過').toBe(0);
      expect(pillRules(tabs()[2], ':hover').length).withContext('停用的不套滑過').toBe(0);
    });

    it('陰影不被頁籤列裁掉：沒捲動、捲到中間、捲到最右，頁籤上下都留 8px 以上；底座高 46px', () => {
      host.items = Array.from({ length: 12 }, (_, i) => ({ value: i, label: `第 ${i + 1} 組` }));
      host.value = 0;
      el.style.width = '240px';
      fixture.detectChanges();
      const shadow = pillRules(tabs()[1], ':hover').map(r => r.style.boxShadow).filter(Boolean).pop() ?? '';
      const [, y, blur, spread = 0] = (shadow.match(/-?[\d.]+px/g) ?? []).map(parseFloat);
      expect(blur).withContext('讀得到滑過的陰影').toBeGreaterThan(0);
      // 陰影往下 y+blur、往上 blur-y。修法 A 接受最尾 2px 被切（12-21 實測被切處亮度只差 2～4，看不出）
      const reachDown = y + blur + spread;
      const reachUp = blur - y + spread;
      const l = list();
      expect(l.scrollWidth).withContext('頁籤列要能捲').toBeGreaterThan(l.clientWidth);
      for (const [where, pos] of [['沒捲動', 0], ['捲到中間', (l.scrollWidth - l.clientWidth) / 2], ['捲到最右', l.scrollWidth]] as const) {
        l.scrollLeft = pos;
        const box = l.getBoundingClientRect();
        const seen = tabs().filter(t => {
          const r = t.getBoundingClientRect();
          return r.right > box.left && r.left < box.right;
        });
        expect(seen.length).withContext(where).toBeGreaterThan(0);
        for (const t of seen) {
          const r = t.getBoundingClientRect();
          const below = box.bottom - r.bottom;
          const above = r.top - box.top;
          expect(below).withContext(`${where}：頁籤下方的空間`).toBeGreaterThanOrEqual(8);
          expect(above).withContext(`${where}：頁籤上方的空間`).toBeGreaterThanOrEqual(8);
          expect(below).withContext(`${where}：滑過陰影往下 ${reachDown}px`).toBeGreaterThanOrEqual(reachDown - 2);
          expect(above).withContext(`${where}：滑過陰影往上 ${reachUp}px`).toBeGreaterThanOrEqual(reachUp - 2);
          // 選中的現在沒有陰影；之後加了也要放得下
          const own = css(t).boxShadow;
          if (own !== 'none') {
            const [, oy, ob, os = 0] = (own.match(/-?[\d.]+px/g) ?? []).map(parseFloat);
            expect(below).withContext(`${where}：頁籤自己的陰影`).toBeGreaterThanOrEqual(oy + ob + os - 2);
          }
        }
      }
      expect(tray().getBoundingClientRect().height).withContext('底座高度').toBeCloseTo(46, 0);
    });

    // 2026-12-23：捲到一半的頁籤改成在漸淡裡淡成透明（tabs.component.overflow.spec.ts 驗漸淡），頁籤列不再設圓角
    it('托盤寬度跟著內容，不撐滿外層；頁籤列沒有圓角', () => {
      el.style.width = '800px';
      fixture.detectChanges();
      expect(css(tray()).display).toBe('inline-flex');
      expect(tray().getBoundingClientRect().width).withContext('四個頁籤加尾端按鈕，不到 800px').toBeLessThan(600);
      expect(css(list()).borderTopLeftRadius).toBe('0px');
      expect(css(list()).borderBottomRightRadius).toBe('0px');
    });

    it('尾端放置區：在托盤裡、頁籤列右邊，右側留 8px；放的按鈕不超出托盤、垂直置中', () => {
      const add = el.querySelector('[data-testid="add"]') as HTMLElement;
      const end = el.querySelector('.tabs__end') as HTMLElement;
      const t = tray().getBoundingClientRect();
      const a = add.getBoundingClientRect();
      expect(css(end).paddingRight).toBe('8px');
      expect(a.left).toBeGreaterThanOrEqual(list().getBoundingClientRect().right - 0.5);
      // 托盤 1px 框＋8px 內距
      expect(t.right - a.right).withContext('按鈕到托盤右緣').toBeGreaterThanOrEqual(9 - 0.5);
      expect(a.top).toBeGreaterThanOrEqual(t.top);
      expect(a.bottom).toBeLessThanOrEqual(t.bottom);
      expect(Math.abs((a.top + a.bottom) / 2 - (t.top + t.bottom) / 2)).toBeLessThan(1);
    });

    it('選中的頁籤捲進看得到的範圍時，離頁籤列邊緣留 8px，不貼著托盤邊框', () => {
      // 捲到頭尾時瀏覽器本來就停在內距外；中間的頁籤才看得出有沒有算進內距
      host.items = Array.from({ length: 12 }, (_, i) => ({ value: i, label: `第 ${i + 1} 組` }));
      host.value = 0;
      el.style.width = '240px';
      fixture.detectChanges();
      const box = () => list().getBoundingClientRect();
      host.value = 6;
      fixture.detectChanges();
      const right = tabs()[6].getBoundingClientRect().right;
      expect(list().scrollLeft).withContext('有往右捲').toBeGreaterThan(0);
      expect(list().scrollLeft).withContext('不是捲到底').toBeLessThan(list().scrollWidth - list().clientWidth - 1);
      expect(box().right - right).withContext('右邊留 8px').toBeGreaterThanOrEqual(8 - 1);
      host.value = 3;
      fixture.detectChanges();
      expect(list().scrollLeft).withContext('不是捲回最左').toBeGreaterThan(1);
      expect(tabs()[3].getBoundingClientRect().left - box().left).withContext('左邊留 8px').toBeGreaterThanOrEqual(8 - 1);
    });

    it('鍵盤焦點：選中的深灰頁籤白框、往內 4px（藍在深灰上不到 3:1）；未選中 calmblue/70 #2980ab 框（灰底也到 3:1）', () => {
      tabs()[0].focus();
      expect(tabs()[0].matches(':focus-visible')).withContext('程式聚焦算鍵盤焦點').toBeTrue();
      expect(css(tabs()[0]).outlineColor).toBe('rgb(255, 255, 255)');
      expect(css(tabs()[0]).outlineOffset).toBe('-4px');
      tabs()[1].focus();
      expect(css(tabs()[1]).outlineColor).toBe('rgb(41, 128, 171)');
      expect(css(tabs()[1]).outlineOffset).toBe('-2px');
    });

    it('強制色彩：選中用 Highlight 底、HighlightText 字與焦點框；托盤框 CanvasText（Karma 不在強制色彩模式，查規則本身）', () => {
      const fc = 'forced-colors: active';
      const low = (v: string) => v.toLowerCase();
      const sel = pillRules(tabs()[0], '', fc);
      expect(sel.some(r => low(r.style.backgroundColor) === 'highlight')).withContext('選中底 Highlight').toBeTrue();
      expect(sel.some(r => low(r.style.color) === 'highlighttext')).withContext('選中字 HighlightText').toBeTrue();
      expect(pillRules(tabs()[0], ':focus-visible', fc).some(r => low(r.style.outlineColor) === 'highlighttext'))
        .withContext('選中的焦點框 HighlightText').toBeTrue();
      expect(pillRules(tabs()[1], '', fc).some(r => low(r.style.backgroundColor) === 'highlight'))
        .withContext('未選中的不套 Highlight').toBeFalse();
      expect(pillRules(tray(), '', fc).some(r => low(r.style.borderTopColor) === 'canvastext')).withContext('托盤框 CanvasText').toBeTrue();
      // 選中的 forced-color-adjust: none 會傳給小標籤；透明底標籤的字要跟著 HighlightText，不能留白色（淺色 Highlight 上看不見）
      for (const v of ['--text/body', '--text/title', '--text/body-light']) {
        expect(sel.some(r => low(r.style.getPropertyValue(v).trim()) === 'highlighttext')).withContext(`選中的 ${v} 是 HighlightText`).toBeTrue();
      }
    });

    it('減少動態：膠囊頁籤沒有轉場（規則要含 tabs--pill，權重才蓋得過膠囊的轉場）', () => {
      const rm = pillRules(tabs()[1], '', 'prefers-reduced-motion: reduce');
      expect(rm.some(r => r.style.transitionProperty === 'none')).toBeTrue();
    });

    describe('頁籤裡的小標籤', () => {
      beforeEach(() => {
        host.items = [
          { value: 'a', label: '第一組', tags: [{ text: '標籤甲', color: 'LightWhite' }, { text: '標籤乙', color: 'Golden' }] },
          { value: 'b', label: '第二組', tags: [{ text: '標籤甲', color: 'LightWhite' }, { text: '標籤乙', color: 'Golden' }] },
          { value: 'c', label: '第三組' },
        ];
        fixture.detectChanges();
      });

      it('每個標籤用 app-label XXS 顯示在名稱後面；沒給 tags 的頁籤沒有標籤', () => {
        const labels = Array.from(tabs()[0].querySelectorAll('app-label'));
        expect(labels.map(l => l.textContent?.trim())).toEqual(['標籤甲', '標籤乙']);
        labels.forEach(l => expect(l.querySelector('.label--xxs')).not.toBeNull());
        const name = (tabs()[0].querySelector('.tabs__label') as HTMLElement).getBoundingClientRect();
        expect(labels[0].getBoundingClientRect().left).toBeGreaterThanOrEqual(name.right);
        expect(tabs()[2].querySelector('app-label')).toBeNull();
      });

      it('標籤文字算進頁籤名稱，報讀軟體一起念（沒有 aria-hidden）；名稱和標籤之間用看不見的逗號隔開，不連成一個詞', () => {
        const t = tabs()[0];
        expect(t.querySelector('[aria-hidden="true"] app-label, app-label[aria-hidden="true"]')).toBeNull();
        expect((t.textContent ?? '').replace(/\s+/g, '')).toBe('第一組，標籤甲，標籤乙');
        const commas = Array.from(t.querySelectorAll('.tabs__sr'));
        expect(commas.length).toBe(2);
        commas.forEach(c => {
          expect(c.getBoundingClientRect().width).withContext('逗號看不見').toBeLessThanOrEqual(1);
          expect((c.nextElementSibling as HTMLElement).tagName).withContext('逗號接在標籤前面').toBe('APP-LABEL');
        });
      });

      it('三種透明底標籤（LightWhite、Transparent、GreyOutline）在選中的深灰頁籤上都改白；White 標籤維持白底深灰字', () => {
        host.items = ['a', 'b'].map(v => ({
          value: v,
          label: v === 'a' ? '第一組' : '第二組',
          tags: (['LightWhite', 'Transparent', 'GreyOutline', 'White'] as const).map(color => ({ text: color, color })),
        }));
        fixture.detectChanges();
        const text = (i: number, k: number) => css(tabs()[i].querySelectorAll('.label__text')[k]).color;
        for (const k of [0, 1, 2]) {
          expect(text(0, k)).withContext(`選中、第 ${k + 1} 種透明底`).toBe('rgb(255, 255, 255)');
          expect(text(1, k)).withContext(`未選中、第 ${k + 1} 種透明底`).not.toBe('rgb(255, 255, 255)');
        }
        expect(text(1, 1)).withContext('未選中 Transparent').toBe('rgb(104, 104, 104)');
        expect(text(1, 2)).withContext('未選中 GreyOutline').toBe('rgb(104, 104, 104)');
        const white = (i: number) => tabs()[i].querySelectorAll('.label')[3] as HTMLElement;
        expect(css(white(0)).backgroundColor).withContext('選中時 White 標籤還是白底').toBe('rgb(255, 255, 255)');
        expect(text(0, 3)).withContext('選中時 White 標籤的字不變白').toBe('rgb(104, 104, 104)');
      });

      it('選中的深灰頁籤：透明底標籤的字改白；有底色的標籤不變', () => {
        const text = (i: number, k: number) => css(tabs()[i].querySelectorAll('.label__text')[k]).color;
        expect(text(0, 0)).withContext('選中、透明底').toBe('rgb(255, 255, 255)');
        expect(text(1, 0)).withContext('未選中、可以點的 LightWhite 改深灰（淺灰在托盤上不到 4.5:1）').toBe('rgb(104, 104, 104)');
        expect(text(0, 1)).withContext('有底色的不跟著變').toBe(text(1, 1));
      });

      it('底線外觀也顯示標籤，選中時透明底標籤的字不變', async () => {
        host.appearance = 'underline';
        fixture.detectChanges();
        // 標籤的字色本身沒有轉場，直接量就是終點；頁籤的字色、底色有轉場，先跳到終點，之後標籤加了轉場也不會變成偶發紅
        finishAnimations();
        expect(tabs()[0].querySelectorAll('app-label').length).toBe(2);
        expect(css(tabs()[0].querySelector('.label__text')!).color).toBe('rgb(147, 147, 147)');
      });

      it('最長名稱加全圓角前置標籤、兩個後置標籤，放在 240px 寬：頁籤不截字、不換行，頁籤列左右捲動，托盤不超出', () => {
        const two = [{ text: '標籤甲', color: 'LightWhite' as const }, { text: '標籤乙', color: 'Golden' as const, shape: 'round' as const }];
        const pre = [{ text: '90000001', color: 'White' as const, shape: 'round' as const }];
        host.items = Array.from({ length: 4 }, (_, i) => ({ value: i, label: `名稱很長的第 ${i + 1} 組資料`, prefixTags: pre, tags: two }));
        host.value = 0;
        el.style.width = '240px';
        fixture.detectChanges();
        tabs().forEach(t => {
          expect(t.scrollWidth).withContext('頁籤裡面沒被截').toBeLessThanOrEqual(t.clientWidth);
          const r = t.getBoundingClientRect();
          t.querySelectorAll('app-label, .tabs__label').forEach(n => {
            const b = n.getBoundingClientRect();
            expect(b.top).toBeGreaterThanOrEqual(r.top);
            expect(b.bottom).toBeLessThanOrEqual(r.bottom);
          });
        });
        expect(new Set(tabs().map(t => Math.round(t.getBoundingClientRect().top))).size).withContext('一排').toBe(1);
        expect(list().scrollWidth).toBeGreaterThan(list().clientWidth);
        expect(tray().getBoundingClientRect().right).toBeLessThanOrEqual(el.getBoundingClientRect().right + 0.5);
        expect(tray().getBoundingClientRect().height).withContext('有標籤時底座高度不變').toBeCloseTo(46, 0);
      });
    });
  });
});
