import { ApplicationRef, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TabItem, TabsAppearance, TabsComponent } from './tabs.component';

/**
 * app-tabs 放不下時（2026-12-23 DS-10 後續，原型第 8 種）：
 * - 該側還有超過 1px 沒露出時，那一側的頁籤列漸淡，浮出一顆 24px 的箭頭（app-icon-btn size="12"）；捲到盡頭就消失。
 * - 漸淡寬度：膠囊 40px（離邊緣 8＋箭頭 24＋8），底線 36px（4＋24＋8）。只有有內容的那一側淡。
 * - 點箭頭：捲到被切的那顆整顆露出，停在另一側箭頭旁；不改選中、不送 valueChange、不移動焦點。
 *   連按時從上一次的目標接著算。箭頭消失時滑鼠還在上面，保留點擊範圍，點了不做事。
 * - 選中的頁籤改變、用鍵盤把焦點移到頁籤時，捲到避開兩側箭頭；離盡頭不到一個漸淡寬就捲到底，
 *   但捲到底之後那顆仍要整顆在箭頭外。頁籤比扣掉兩側漸淡還寬時，以左邊對齊。
 * - 滾輪：停在頁籤列上、上下為主的滾動改成左右捲；捲到那個方向的盡頭、左右為主、按住 Ctrl 時不攔。行、頁換算成像素。
 * - 大小改變（外框、頁籤、字型）時重新判斷箭頭；使用者沒自己捲過時，選中的頁籤再捲進來一次。
 * - 箭頭不在 Tab 順序（內層按鈕 tabindex -1），箭頭 aria-hidden。
 * 全部量真的 DOM。
 */
@Component({
  standalone: true,
  imports: [TabsComponent],
  template: `
    <div class="frame" [style.width.px]="width" [style.font-size.px]="fontSize">
      <app-tabs ariaLabel="分組" [items]="items" [value]="value" [appearance]="appearance"
        (valueChange)="value = $event; changes.push($event)">
        @if (end) { <button type="button" data-testid="add">新增</button> }
      </app-tabs>
    </div>
  `,
})
class HostComponent {
  items: TabItem[] = many(10);
  value: string | number | null = 0;
  appearance: TabsAppearance = 'pill';
  width = 360;
  fontSize = 14;
  end = true;
  changes: Array<string | number> = [];
}

function many(n: number, label = (i: number) => `第 ${i + 1} 組`): TabItem[] {
  return Array.from({ length: n }, (_, i) => ({ value: i, label: label(i) }));
}

const frame = () => new Promise<void>(r => requestAnimationFrame(() => r()));
const frames = async (n = 3) => { for (let i = 0; i < n; i++) await frame(); };

describe('TabsComponent 放不下時：箭頭、漸淡、滾輪', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let el: HTMLElement;

  const list = () => el.querySelector('.tabs__list') as HTMLElement;
  const tabs = () => Array.from(el.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const arrowL = () => el.querySelector('.tabs__arrow--left') as HTMLElement;
  const arrowR = () => el.querySelector('.tabs__arrow--right') as HTMLElement;
  const btn = (a: HTMLElement) => a.querySelector('button') as HTMLButtonElement;
  const on = (a: HTMLElement) => a.classList.contains('is-on');
  const max = () => list().scrollWidth - list().clientWidth;
  const fade = (side: 'l' | 'r') => getComputedStyle(list()).getPropertyValue(`--_f${side}`).trim();
  /** 頁籤整顆在兩側（亮著的）箭頭區外面 */
  const clear = (t: HTMLElement, z: number) => {
    const r = t.getBoundingClientRect();
    const b = list().getBoundingClientRect();
    const zl = on(arrowL()) ? z : 0;
    const zr = on(arrowR()) ? z : 0;
    return r.left >= b.left + zl - 0.5 && r.right <= b.right - zr + 0.5;
  };
  const selected = () => el.querySelector('[role="tab"][aria-selected="true"]') as HTMLElement;
  /** 等捲動停下來：連續 3 幀 scrollLeft 不變 */
  const settle = async () => {
    let last = -1, same = 0;
    for (let i = 0; i < 120 && same < 3; i++) {
      await frame();
      same = list().scrollLeft === last ? same + 1 : 0;
      last = list().scrollLeft;
    }
  };
  const reducedMotion = () => {
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q.includes('prefers-reduced-motion') ? ({ matches: true, media: q } as MediaQueryList) : real(q));
  };
  const render = async (opts: Partial<Pick<HostComponent, 'items' | 'value' | 'appearance' | 'width' | 'fontSize' | 'end'>>) => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    Object.assign(host, opts);
    el = fixture.nativeElement;
    // 固定在視窗左上角：測試頁的 body 還有測試框架自己的內容，元件接在後面可能落在視窗外，
    // 點座標（elementFromPoint）會拿到 null，聚焦也會捲動整頁，結果隨測試順序變
    el.style.cssText = 'position: fixed; top: 0; left: 0; z-index: 2147483647; background: #fff';
    document.body.appendChild(el);
    fixture.detectChanges();
    await frames();
  };
  const wheel = (init: WheelEventInit, target: Element = tabs()[0]) => {
    const ev = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(ev);
    return ev;
  };

  afterEach(() => {
    fixture?.destroy();
    el?.remove();
  });

  for (const [appearance, width, z, inset, endGap] of [['pill', 360, 40, 8, 12], ['underline', 600, 36, 4, 8]] as const) {
    describe(`箭頭與漸淡（${appearance}）`, () => {
      // 20 個頁籤、選中第 11 個：不管 CI 的字型比較窄或比較寬，選中的都在中間、兩邊都有內容（寫死寬度與位置會受字型影響）
      const items = appearance === 'pill' ? many(20) : many(20, i => `規劃 ${i + 1}`);
      const mid = 10;

      it('T1-1 只有右邊有內容：只出右箭頭，只有右側漸淡', async () => {
        await render({ appearance, width, items, value: 0 });
        expect(max()).withContext('放不下').toBeGreaterThan(50);
        expect(on(arrowR())).toBeTrue();
        expect(on(arrowL())).toBeFalse();
        expect(fade('r')).toBe(`${z}px`);
        expect(fade('l')).toBe('0px');
        expect(getComputedStyle(list()).maskImage).withContext('有漸淡').not.toBe('none');
      });

      it('T1-2 只有左邊有內容：只出左箭頭，只有左側漸淡', async () => {
        await render({ appearance, width, items, value: 19 });
        expect(list().scrollLeft).toBeCloseTo(max(), 0);
        expect(on(arrowL())).toBeTrue();
        expect(on(arrowR())).toBeFalse();
        expect(fade('l')).toBe(`${z}px`);
        expect(fade('r')).toBe('0px');
      });

      it('T1-3 兩邊都有內容：兩顆箭頭、兩側漸淡，選中的頁籤整顆在箭頭外', async () => {
        await render({ appearance, width, items, value: mid });
        expect(on(arrowL())).toBeTrue();
        expect(on(arrowR())).toBeTrue();
        expect(fade('l')).toBe(`${z}px`);
        expect(fade('r')).toBe(`${z}px`);
        expect(clear(selected(), z)).toBeTrue();
      });

      it('T1-4 放得下：兩顆箭頭都不出，沒有漸淡', async () => {
        await render({ appearance, width: 1400, items: items.slice(0, 6), value: 0 });
        expect(max()).toBeLessThanOrEqual(0);
        expect(on(arrowL())).toBeFalse();
        expect(on(arrowR())).toBeFalse();
        expect(getComputedStyle(list()).maskImage).toBe('none');
      });

      it('只有 1 個頁籤：沒有箭頭、沒有漸淡', async () => {
        await render({ appearance, width, items: many(1), value: 0 });
        expect(on(arrowL())).toBeFalse();
        expect(on(arrowR())).toBeFalse();
        expect(getComputedStyle(list()).maskImage).toBe('none');
      });

      it('T1-5 捲了 1px 不算有內容（不到 1px 的捲動誤差不出箭頭）', async () => {
        await render({ appearance, width, items, value: 0 });
        list().scrollLeft = 1;
        await frames(2);
        expect(list().scrollLeft).toBe(1);
        expect(on(arrowL())).toBeFalse();
        list().scrollLeft = 2;
        await frames(2);
        expect(on(arrowL())).toBeTrue();
      });

      it('T1-6／T1-7 箭頭不在 Tab 順序、報讀不念：內層按鈕 tabindex -1，箭頭 aria-hidden', async () => {
        await render({ appearance, width, items, value: 4 });
        for (const a of [arrowL(), arrowR()]) {
          expect(a.getAttribute('aria-hidden')).toBe('true');
          const focusable = Array.from(a.querySelectorAll<HTMLElement>('button, [tabindex]'));
          expect(focusable.length).toBeGreaterThan(0);
          for (const f of focusable) expect(f.tabIndex).withContext(f.outerHTML.slice(0, 60)).toBe(-1);
        }
      });

      it('箭頭 24px，垂直置中在頁籤列；離邊緣、到尾端的距離', async () => {
        await render({ appearance, width, items, value: mid });
        expect(on(arrowL()) && on(arrowR())).withContext('前提：兩顆箭頭都亮').toBeTrue();
        const a = btn(arrowR()).getBoundingClientRect();
        const l = btn(arrowL()).getBoundingClientRect();
        const b = list().getBoundingClientRect();
        const t = selected().getBoundingClientRect();
        const add = (el.querySelector('[data-testid="add"]') as HTMLElement).getBoundingClientRect();
        expect(a.width).toBe(24);
        expect(a.height).toBe(24);
        expect(l.left - b.left).withContext('左箭頭離頁籤列左緣').toBeCloseTo(inset, 0);
        expect(b.right - a.right).withContext('右箭頭離頁籤列右緣').toBeCloseTo(inset, 0);
        expect(add.left - a.right).withContext('右箭頭到尾端內容').toBeCloseTo(endGap, 0);
        const lift = appearance === 'underline' ? 1 : 0;
        expect((t.top + t.bottom) / 2 - (a.top + a.bottom) / 2).withContext('箭頭中心比頁籤中心高').toBeCloseTo(lift, 0);
        if (appearance === 'underline') {
          const bar = el.querySelector('.tabs') as HTMLElement;
          expect(bar.getBoundingClientRect().bottom - a.bottom).withContext('箭頭底邊在 2px 灰線上方').toBeGreaterThanOrEqual(2);
        }
      });

      it('箭頭疊在頁籤上：點箭頭的位置，點到的是箭頭不是頁籤', async () => {
        await render({ appearance, width, items, value: mid });
        expect(on(arrowL()) && on(arrowR())).withContext('前提：兩顆箭頭都亮').toBeTrue();
        for (const a of [arrowL(), arrowR()]) {
          const r = btn(a).getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          expect(hit?.closest('.tabs__arrow')).toBe(a);
        }
      });
    });
  }

  describe('點箭頭', () => {
    it('T2-1 按右箭頭：被切的那顆整顆露出，左緣停在左箭頭旁；選中的不變、不送 valueChange', async () => {
      reducedMotion();
      await render({ value: 0 });
      const b = list().getBoundingClientRect();
      const cut = tabs().find(t => t.getBoundingClientRect().right > b.right - 40 + 0.5)!;
      expect(cut).toBeDefined();
      btn(arrowR()).click();
      await frames(2);
      const r = cut.getBoundingClientRect();
      expect(r.left - b.left).withContext('被切的那顆左緣＝左側箭頭區寬').toBeCloseTo(40, 0);
      expect(clear(cut, 40)).toBeTrue();
      expect(host.value).toBe(0);
      expect(host.changes).toEqual([]);
    });

    it('按左箭頭：被切的那顆整顆露出，右緣停在右箭頭旁', async () => {
      reducedMotion();
      await render({ value: 9 });
      const b = list().getBoundingClientRect();
      const cut = [...tabs()].reverse().find(t => t.getBoundingClientRect().left < b.left + 40 - 0.5)!;
      btn(arrowL()).click();
      await frames(2);
      const r = cut.getBoundingClientRect();
      expect(b.right - r.right).toBeCloseTo(40, 0);
      expect(clear(cut, 40)).toBeTrue();
    });

    it('連按到底：右箭頭消失；左箭頭往回捲', async () => {
      reducedMotion();
      await render({ value: 0 });
      for (let i = 0; i < 10 && on(arrowR()); i++) { btn(arrowR()).click(); await frames(2); }
      expect(list().scrollLeft).toBeCloseTo(max(), 0);
      expect(on(arrowR())).toBeFalse();
      const end = list().scrollLeft;
      btn(arrowL()).click();
      await frames(2);
      expect(list().scrollLeft).toBeLessThan(end);
      expect(on(arrowR())).toBeTrue();
    });

    it('T2-4 平滑捲動還沒停又按一次：從上一次的目標接著算，跟慢慢按兩下停在同一個地方', async () => {
      reducedMotion();
      await render({ value: 0 });
      btn(arrowR()).click(); await frames(2);
      btn(arrowR()).click(); await frames(2);
      const twice = list().scrollLeft;
      expect(twice).toBeGreaterThan(0);
      fixture.destroy(); el.remove();
      (window.matchMedia as jasmine.Spy).and.callThrough();
      await render({ value: 0 });
      btn(arrowR()).click();
      btn(arrowR()).click();
      await settle();
      expect(list().scrollLeft).toBeCloseTo(twice, 0);
    });

    it('T2-5／T2-6 點箭頭不移動焦點、不選頁籤：按下時擋掉預設的聚焦', async () => {
      reducedMotion();
      await render({ value: 4 });
      selected().focus();
      const focused = document.activeElement;
      const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      btn(arrowR()).dispatchEvent(down);
      expect(down.defaultPrevented).toBeTrue();
      btn(arrowR()).click();
      await frames(2);
      expect(document.activeElement).toBe(focused);
      expect(host.changes).toEqual([]);
    });

    it('T2-8 箭頭消失時滑鼠還在上面：保留點擊範圍，點了不做事；滑鼠離開才移除', async () => {
      reducedMotion();
      await render({ value: 0 });
      arrowR().dispatchEvent(new PointerEvent('pointerenter'));
      list().scrollLeft = max();
      await frames(2);
      expect(on(arrowR())).toBeFalse();
      const r = btn(arrowR()).getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      expect(document.elementFromPoint(x, y)?.closest('.tabs__arrow')).withContext('還擋在頁籤上面').toBe(arrowR());
      const before = list().scrollLeft;
      btn(arrowR()).click();
      await frames(2);
      expect(list().scrollLeft).toBe(before);
      expect(host.changes).toEqual([]);
      arrowR().dispatchEvent(new PointerEvent('pointerleave'));
      await frames(1);
      expect(document.elementFromPoint(x, y)?.closest('[role="tab"]')).withContext('滑鼠離開後，那個位置是頁籤').toBeTruthy();
    });

    it('T2-12 按過箭頭後使用者自己捲回去（拖、觸控板），再按：從目前的位置算，不用上一次的目標', async () => {
      reducedMotion();
      await render({ value: 0 });
      btn(arrowR()).click(); await frames(2);
      const first = list().scrollLeft;
      list().scrollLeft = 0;
      await frames(2);
      btn(arrowR()).click(); await frames(2);
      expect(list().scrollLeft).toBeCloseTo(first, 0);
    });

    for (const wideW of [280, 520]) {
      it(`T2-14 有一顆比「扣掉兩側漸淡」還寬的頁籤（${wideW}px）：從任何位置按箭頭，都往按的方向走，連按走得到盡頭`, async () => {
        reducedMotion();
        await render({ width: 300, items: many(10), value: 0, end: false });
        tabs()[2].style.width = `${wideW}px`;
        await frames(2);
        const m = max();
        expect(tabs()[2].getBoundingClientRect().width).withContext('前提：比扣掉兩側漸淡還寬').toBeGreaterThan(list().clientWidth - 80);
        for (const dir of [1, -1] as const) {
          for (let start = 0; start <= m; start += 25) {
            list().scrollLeft = start;
            await frames(1);
            const s0 = list().scrollLeft;
            const atEnd = dir > 0 ? s0 >= m - 1 : s0 <= 1;
            if (atEnd) continue;
            btn(dir > 0 ? arrowR() : arrowL()).click();
            await frames(1);
            expect((list().scrollLeft - s0) * dir).withContext(`dir ${dir}，從 ${s0} 按，停在 ${list().scrollLeft}`).toBeGreaterThanOrEqual(1);
          }
        }
        // 從頭連按右箭頭，走得到盡頭
        list().scrollLeft = 0;
        await frames(1);
        for (let i = 0; i < 20 && on(arrowR()); i++) { btn(arrowR()).click(); await frames(1); }
        expect(list().scrollLeft).toBeCloseTo(m, 0);
        // 走到盡頭後按一次左箭頭要往左動：上一次的目標若超出可捲範圍，會一直等不到「到位」，這一下就從錯的位置算
        btn(arrowL()).click();
        await frames(1);
        expect(list().scrollLeft).withContext('到盡頭後按左箭頭').toBeLessThan(m - 1);
      });
    }

    it('T2-14b 往左按、被切的是一顆比「扣掉兩側漸淡」還寬的頁籤：以它的左邊對齊，停在左箭頭旁', async () => {
      reducedMotion();
      await render({ width: 300, items: many(10), value: 9, end: false });
      const t = tabs()[2];
      t.style.width = '520px';
      await frames(2);
      const x1 = t.getBoundingClientRect().right - list().getBoundingClientRect().left + list().scrollLeft;
      // 寬頁籤只剩右緣 2px 在左側漸淡裡：往左按時，被切的就是它
      list().scrollLeft = x1 - 40 - 2;
      await frames(2);
      btn(arrowL()).click();
      await frames(2);
      // 捲動位置取整數時往更露出的方向捨去，所以左緣在 40～41px 之間
      const left = t.getBoundingClientRect().left - list().getBoundingClientRect().left;
      expect(left).withContext('左緣停在左箭頭旁').toBeGreaterThanOrEqual(40 - 0.01);
      expect(left).withContext('左緣停在左箭頭旁').toBeLessThan(41);
    });

    it('T2-15 按箭頭的平滑捲動被使用者左右捲打斷：下次按箭頭從使用者捲到的位置算', async () => {
      await render({ value: 0 });
      btn(arrowR()).click();
      await frame();
      // 使用者在觸控板上左右滑：瀏覽器自己捲，並中止程式的平滑捲動（這裡用瞬間捲動代替瀏覽器的捲動）
      wheel({ deltaX: -40, deltaY: 0 });
      list().scrollTo({ left: 20, behavior: 'instant' as ScrollBehavior });
      await new Promise(r => setTimeout(r, 600));
      expect(list().scrollLeft).withContext('前提：瀏覽器的瞬間捲動中止了平滑捲動').toBeCloseTo(20, 0);
      const b = list().getBoundingClientRect();
      const cut = tabs().find(t => t.getBoundingClientRect().right > b.right - 40 + 0.5)!;
      reducedMotion();
      btn(arrowR()).click();
      await frames(2);
      expect(cut.getBoundingClientRect().left - list().getBoundingClientRect().left).withContext('被切的那顆停在左箭頭旁').toBeCloseTo(40, 0);
    });

    it('T2-16 按箭頭的平滑捲動還在跑時，頁面換掉選中的頁籤、新的那顆當下在箭頭外：動畫停下，那顆留在箭頭外', async () => {
      // 新選中的在中間、當下整顆露出：捲進畫面算出來不用移動。沒中止動畫的話，動畫跑完會把它帶到左箭頭底下
      await render({ items: many(20), value: 10 });
      btn(arrowR()).click();
      const start = list().scrollLeft;
      for (let i = 0; i < 30 && list().scrollLeft === start; i++) await frame();
      expect(list().scrollLeft).withContext('前提：平滑捲動開始了').toBeGreaterThan(start);
      // 當下整顆在箭頭外、而且不是原本選中的頁籤裡，挑最右邊那顆：動畫往右捲，它離左箭頭最遠
      const idx = tabs().map((x, i) => (clear(x, 40) && i !== 10 ? i : -1)).filter(i => i >= 0).pop()!;
      expect(idx).withContext('前提：有一顆整顆在箭頭外').toBeDefined();
      const t = tabs()[idx];
      host.value = idx;
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 700));
      expect(clear(t, 40)).withContext(`scrollLeft ${list().scrollLeft}`).toBeTrue();
    });

    it('T2-16b 按箭頭的平滑捲動還在跑時，鍵盤移到一顆當下在箭頭外的頁籤：那顆留在箭頭外', async () => {
      // Chrome 的 focus() 自己會中止平滑捲動，這條在舊的做法也會過；留著防「聚焦後又被捲走」
      await render({ items: many(20), value: 10 });
      const t = selected();
      btn(arrowR()).click();
      await frame();
      expect(clear(t, 40)).withContext('前提：動畫剛開始，還在箭頭外').toBeTrue();
      t.focus();
      await new Promise(r => setTimeout(r, 700));
      expect(clear(t, 40)).withContext(`scrollLeft ${list().scrollLeft}`).toBeTrue();
    });

    it('T2-17 手指連點箭頭（觸控螢幕筆電）：箭頭在兩下之間消失時保留點擊範圍，下一下不會點到頁籤；過一會才移除', async () => {
      reducedMotion();
      await render({ value: 0 });
      const a = arrowR();
      a.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
      a.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'touch' }));
      list().scrollLeft = max();
      await frames(2);
      expect(on(a)).toBeFalse();
      expect(a.classList.contains('is-ghost')).toBeTrue();
      const r = btn(a).getBoundingClientRect();
      expect(document.elementFromPoint(r.left + 12, r.top + 12)?.closest('.tabs__arrow')).toBe(a);
      await new Promise(r2 => setTimeout(r2, 800));
      expect(a.classList.contains('is-ghost')).withContext('過一會才移除').toBeFalse();
    });

    it('T2-18 滑鼠點的頁籤（不是鍵盤聚焦）不在按下時捲：頁籤不會從游標底下移走', async () => {
      await render({ value: 4 });
      const b = list().getBoundingClientRect();
      const r = selected().getBoundingClientRect();
      list().scrollLeft += r.right - b.right + 10;
      await frames(2);
      const pos = list().scrollLeft;
      const matches = Element.prototype.matches;
      spyOn(Element.prototype, 'matches').and.callFake(function (this: Element, sel: string) {
        return sel === ':focus-visible' ? false : matches.call(this, sel);
      });
      selected().focus();
      await frames(2);
      expect(list().scrollLeft).toBe(pos);
    });

    it('T2-19 頁籤位置有小數時，捲進畫面後邊緣完全不進漸淡（瀏覽器只存整數的捲動位置）', async () => {
      await render({ items: many(20), value: 0 });
      const z = 40;
      const lb = () => list().getBoundingClientRect();
      const x = (t: HTMLElement) => ({ x0: t.getBoundingClientRect().left - lb().left + list().scrollLeft, x1: t.getBoundingClientRect().right - lb().left + list().scrollLeft });
      // 調整前面一顆頁籤的寬度，讓算出來的捲動位置帶指定範圍的小數
      const tune = async (pre: HTMLElement, raw: () => number, lo: number, hi: number) => {
        const w0 = Math.ceil(pre.getBoundingClientRect().width) + 2;
        for (let k = 0; k < 10; k++) {
          pre.style.width = `${w0 + k * 0.1}px`;
          await frames(1);
          const f = raw() - Math.floor(raw());
          if (f > lo && f < hi) return true;
        }
        return false;
      };
      // 右邊對齊：小數 0.05～0.45，四捨五入會往回捨，右緣停進右側漸淡
      const r = 12;
      expect(await tune(tabs()[1], () => x(tabs()[r]).x1 - (list().clientWidth - z), 0.05, 0.45)).withContext('前提：右邊對齊的位置有小數').toBeTrue();
      host.value = r;
      fixture.detectChanges();
      await frames(2);
      expect(selected().getBoundingClientRect().right).withContext('右緣不進右側漸淡').toBeLessThanOrEqual(lb().right - z + 0.01);
      // 左邊對齊：先捲到盡頭，選左邊被切的頁籤；小數 0.55～0.95，四捨五入會往前進，左緣停進左側漸淡
      host.value = 19;
      fixture.detectChanges();
      await frames(2);
      const l = 8;
      expect(await tune(tabs()[2], () => x(tabs()[l]).x0 - z, 0.55, 0.95)).withContext('前提：左邊對齊的位置有小數').toBeTrue();
      host.value = l;
      fixture.detectChanges();
      await frames(2);
      expect(selected().getBoundingClientRect().left).withContext('左緣不進左側漸淡').toBeGreaterThanOrEqual(lb().left + z - 0.01);
      // 比「扣掉兩側漸淡」還寬的頁籤：左邊對齊；小數 0.55～0.95 時同樣不能進左側漸淡
      const wide = 15;
      tabs()[wide].style.width = `${list().clientWidth}px`;
      await frames(1);
      expect(await tune(tabs()[3], () => x(tabs()[wide]).x0 - z, 0.55, 0.95)).withContext('前提：寬頁籤的位置有小數').toBeTrue();
      host.value = wide;
      fixture.detectChanges();
      await frames(2);
      expect(selected().getBoundingClientRect().left).withContext('寬頁籤左緣不進左側漸淡').toBeGreaterThanOrEqual(lb().left + z - 0.01);
    });

    it('T2-19b 按箭頭時，被切的頁籤位置有小數：捲完邊緣完全不進漸淡', async () => {
      reducedMotion();
      await render({ items: many(20), value: 0 });
      const z = 40;
      const lb = () => list().getBoundingClientRect();
      const x = (t: HTMLElement) => ({ x0: t.getBoundingClientRect().left - lb().left + list().scrollLeft, x1: t.getBoundingClientRect().right - lb().left + list().scrollLeft });
      const cutRight = () => tabs().find(t => t.getBoundingClientRect().right > lb().right - z + 0.5)!;
      const cutLeft = () => [...tabs()].reverse().find(t => t.getBoundingClientRect().left < lb().left + z - 0.5)!;
      const tune = async (pre: HTMLElement, raw: () => number, lo: number, hi: number) => {
        const w0 = Math.ceil(pre.getBoundingClientRect().width) + 2;
        for (let k = 0; k < 10; k++) {
          pre.style.width = `${w0 + k * 0.1}px`;
          await frames(1);
          const f = raw() - Math.floor(raw());
          if (f > lo && f < hi) return true;
        }
        return false;
      };
      // 按右箭頭：被切的那顆左邊對齊；小數 0.55～0.95，四捨五入會往前進，左緣停進左側漸淡
      expect(await tune(tabs()[1], () => x(cutRight()).x0 - z, 0.55, 0.95)).withContext('前提：左邊對齊的位置有小數').toBeTrue();
      const r = cutRight();
      btn(arrowR()).click();
      await frames(2);
      expect(r.getBoundingClientRect().left).withContext('按右箭頭：左緣不進左側漸淡').toBeGreaterThanOrEqual(lb().left + z - 0.01);
      // 按左箭頭：被切的那顆右邊對齊；小數 0.05～0.45，四捨五入會往回捨，右緣停進右側漸淡
      list().scrollLeft = max();
      await frames(2);
      expect(await tune(tabs()[2], () => x(cutLeft()).x1 - (list().clientWidth - z), 0.05, 0.45)).withContext('前提：右邊對齊的位置有小數').toBeTrue();
      list().scrollLeft = max();
      await frames(2);
      const l = cutLeft();
      btn(arrowL()).click();
      await frames(2);
      expect(l.getBoundingClientRect().right).withContext('按左箭頭：右緣不進右側漸淡').toBeLessThanOrEqual(lb().right - z + 0.01);
    });

    it('T2-11 減少動態：按箭頭直接跳到位置，不平滑捲', async () => {
      reducedMotion();
      await render({ value: 0 });
      btn(arrowR()).click();
      expect(list().scrollLeft).withContext('同一個工作就到位').toBeGreaterThan(0);
    });

    it('沒減少動態：按箭頭是平滑捲（按下的當下還沒到位）', async () => {
      await render({ value: 0 });
      btn(arrowR()).click();
      const now = list().scrollLeft;
      await settle();
      expect(list().scrollLeft).toBeGreaterThan(now);
    });
  });

  describe('選中、聚焦的頁籤避開箭頭', () => {
    it('T2-2 選中的頁籤改到中間：整顆在兩側箭頭外（不是只留頁籤列內距）', async () => {
      await render({ value: 0 });
      host.value = 6;
      fixture.detectChanges();
      await frames(2);
      expect(on(arrowL())).toBeTrue();
      expect(on(arrowR())).toBeTrue();
      expect(clear(selected(), 40)).toBeTrue();
    });

    it('T2-3 離開頭不到一個漸淡寬：不能為了捲到底把選中的頁籤捲回右箭頭底下', async () => {
      // 先在放得下的寬度量第 8 個頁籤的右緣，再挑一個寬度，讓它只要捲 10px 就能避開右箭頭
      await render({ appearance: 'underline', items: many(10, i => `規劃 ${i + 1}`), width: 2000, value: 0 });
      const x1 = tabs()[7].getBoundingClientRect().right - list().getBoundingClientRect().left;
      const endW = (el.querySelector('[data-testid="add"]') as HTMLElement).getBoundingClientRect().width;
      fixture.destroy(); el.remove();
      // 頁籤列寬＝x1＋36－10；外框再加 4px 間距與尾端按鈕
      await render({ appearance: 'underline', items: many(10, i => `規劃 ${i + 1}`), width: Math.round(x1 + 26 + 4 + endW), value: 7 });
      expect(max()).toBeGreaterThan(36);
      expect(clear(selected(), 36)).withContext(`scrollLeft ${list().scrollLeft}`).toBeTrue();
    });

    it('T2-3b 離盡頭不到一個漸淡寬：不能為了捲到底把選中的頁籤推進左箭頭底下', async () => {
      const items = many(10, i => `規劃 ${i + 1}`);
      items[9] = { value: 9, label: 'A' };
      await render({ appearance: 'underline', items, width: 600, value: 0, end: false });
      const w = list().clientWidth;
      // 第 9 個寬到只比「扣掉兩側漸淡」窄 2px；後面只剩一顆很短的，捲到底只差幾 px
      tabs()[8].style.width = `${w - 72 - 2}px`;
      await frames(2);
      host.value = 8;
      fixture.detectChanges();
      await frames(3);
      expect(max() - list().scrollLeft).withContext('前提：離盡頭不到一個漸淡寬').toBeLessThan(36);
      expect(clear(selected(), 36)).withContext(`scrollLeft ${list().scrollLeft}/${max()}`).toBeTrue();
    });

    it('T2-13 箭頭沒亮時點它（剛消失、滑鼠還在上面）不做事：之後字型變大，選中的照樣再捲進來', async () => {
      await render({ value: 9 });
      expect(on(arrowR())).withContext('前提：在盡頭，右箭頭沒亮').toBeFalse();
      btn(arrowR()).click();
      await frames(2);
      host.fontSize = 20;
      fixture.detectChanges();
      await frames(4);
      expect(clear(selected(), 40)).withContext(`scrollLeft ${list().scrollLeft}/${max()}`).toBeTrue();
    });

    it('T2-7 按箭頭把聚焦的頁籤捲出去後，再按方向鍵：新頁籤捲進來並避開箭頭', async () => {
      reducedMotion();
      await render({ value: 0 });
      tabs()[0].focus();
      btn(arrowR()).click(); await frames(2);
      btn(arrowR()).click(); await frames(2);
      tabs()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      fixture.detectChanges();
      await frames(2);
      expect(host.value).toBe(1);
      expect(clear(tabs()[1], 40)).toBeTrue();
    });

    it('T2-9 用滾輪捲走後焦點回到頁籤（Tab 進來）：捲進來並避開箭頭', async () => {
      await render({ value: 4 });
      const b = list().getBoundingClientRect();
      const r = selected().getBoundingClientRect();
      // 讓選中的右緣停在頁籤列右緣內 10px：整顆看得到（瀏覽器原生的聚焦不捲），但在右箭頭區裡
      list().scrollLeft += r.right - b.right + 10;
      await frames(2);
      expect(selected().getBoundingClientRect().right).withContext('前提：整顆在頁籤列範圍內').toBeLessThanOrEqual(b.right);
      expect(clear(selected(), 40)).withContext('前提：選中的在右箭頭區裡').toBeFalse();
      selected().focus();
      await frames(2);
      expect(clear(selected(), 40)).toBeTrue();
    });

    it('T2-10 頁籤比扣掉兩側漸淡還寬：以左邊對齊左側箭頭區', async () => {
      const items = many(14);
      items[3] = { value: 3, label: '一個名稱非常非常長、比頁籤列還寬的頁籤' };
      // 先選別的，再換成它：選中改變只捲一次（初次顯示時大小通知會再捲一次，兩次合起來會掩蓋算錯）
      await render({ width: 300, items, value: 0, end: false });
      host.value = 3;
      fixture.detectChanges();
      await frames(3);
      const r = selected().getBoundingClientRect();
      const b = list().getBoundingClientRect();
      expect(r.width).withContext('前提：比扣掉兩側漸淡還寬').toBeGreaterThan(b.width - 80);
      expect(on(arrowL())).toBeTrue();
      expect(on(arrowR())).withContext('前提：不在盡頭').toBeTrue();
      expect(r.left - b.left).toBeCloseTo(40, 0);
    });
  });

  describe('滾輪', () => {
    it('T3-8 游標停在箭頭上滾輪：頁籤列照樣左右捲，擋掉頁面捲動', async () => {
      await render({ value: 0 });
      const ev = wheel({ deltaY: 100 }, btn(arrowR()));
      expect(ev.defaultPrevented).toBeTrue();
      expect(list().scrollLeft).toBe(100);
    });

    it('T3-9 擋不掉的滾輪事件（同一個手勢前面沒攔）：不自己捲，免得頁面和頁籤列一起捲', async () => {
      await render({ value: 0 });
      const ev = new WheelEvent('wheel', { bubbles: true, cancelable: false, deltaY: 100 });
      tabs()[0].dispatchEvent(ev);
      await frames(1);
      expect(list().scrollLeft).toBe(0);
    });

    it('T3-1 上下滾改成左右捲，擋掉頁面捲動', async () => {
      await render({ value: 0 });
      const ev = wheel({ deltaY: 100 });
      expect(ev.defaultPrevented).toBeTrue();
      expect(list().scrollLeft).toBe(100);
      const back = wheel({ deltaY: -60 });
      expect(back.defaultPrevented).toBeTrue();
      expect(list().scrollLeft).toBe(40);
    });

    it('T3-2 捲到那個方向的盡頭就不攔，換頁面捲', async () => {
      await render({ value: 9 });
      expect(list().scrollLeft).toBeCloseTo(max(), 0);
      const ev = wheel({ deltaY: 100 });
      expect(ev.defaultPrevented).toBeFalse();
      const atStart = await (async () => { list().scrollLeft = 0; await frames(1); return wheel({ deltaY: -100 }); })();
      expect(atStart.defaultPrevented).toBeFalse();
    });

    it('T3-3 左右為主的輸入（觸控板左右滑、Shift＋滾輪）不攔', async () => {
      await render({ value: 0 });
      const ev = wheel({ deltaX: 80, deltaY: 10 });
      expect(ev.defaultPrevented).toBeFalse();
      expect(list().scrollLeft).toBe(0);
    });

    it('T3-4 按住 Ctrl（縮放）不攔', async () => {
      await render({ value: 0 });
      const ev = wheel({ deltaY: 100, ctrlKey: true });
      expect(ev.defaultPrevented).toBeFalse();
      expect(list().scrollLeft).toBe(0);
    });

    it('T3-5 單位是「行」（Firefox）：一行算 16px', async () => {
      await render({ value: 0 });
      wheel({ deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_LINE });
      expect(list().scrollLeft).toBe(48);
    });

    it('T3-6 單位是「頁」：一頁算頁籤列的寬', async () => {
      await render({ value: 0, items: many(30) });
      wheel({ deltaY: 1, deltaMode: WheelEvent.DOM_DELTA_PAGE });
      expect(list().scrollLeft).toBe(list().clientWidth);
    });

    it('T3-7 滾輪與捲動不跑變更偵測', async () => {
      await render({ value: 0 });
      const appRef = TestBed.inject(ApplicationRef);
      const tick = spyOn(appRef, 'tick').and.callThrough();
      for (let i = 0; i < 5; i++) wheel({ deltaY: 40 });
      await frames(2);
      expect(list().scrollLeft).toBe(200);
      expect(tick).not.toHaveBeenCalled();
    });
  });

  describe('觸控裝置', () => {
    // Karma 跑在桌機的 Chrome，切不成觸控裝置，所以直接讀元件樣式裡的 @media 規則（做法同 touch-hide-rules.spec.ts）
    const touchRules = (): CSSStyleRule[] => {
      const out: CSSStyleRule[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try { rules = sheet.cssRules; } catch { continue; }
        for (const rule of Array.from(rules)) {
          if (!(rule instanceof CSSMediaRule)) continue;
          if (!/hover:\s*none/.test(rule.conditionText) || !/pointer:\s*coarse/.test(rule.conditionText)) continue;
          out.push(...Array.from(rule.cssRules).filter((r): r is CSSStyleRule => r instanceof CSSStyleRule));
        }
      }
      return out;
    };

    it('不出箭頭：樣式裡有觸控裝置的規則把箭頭藏起來', async () => {
      await render({ value: 4 });
      const hit = touchRules().find(r => r.selectorText.includes('.tabs__arrow') && r.style.display === 'none');
      expect(hit).withContext('找不到觸控裝置藏箭頭的規則').toBeDefined();
    });

    it('漸淡 32px：兩種外觀都改成 32px', async () => {
      await render({ value: 4 });
      const rules = touchRules().filter(r => r.style.getPropertyValue('--_fade').trim() === '32px');
      expect(rules.some(r => /\.tabs(?![-_])/.test(r.selectorText))).withContext('底線外觀').toBeTrue();
      expect(rules.some(r => r.selectorText.includes('.tabs--pill'))).withContext('膠囊外觀').toBeTrue();
    });
  });

  describe('大小改變', () => {
    it('T4-1 外框變寬到放得下：箭頭消失', async () => {
      await render({ value: 0 });
      expect(on(arrowR())).toBeTrue();
      (el.querySelector('.frame') as HTMLElement).style.width = '1400px';
      await frames(3);
      expect(on(arrowL())).toBeFalse();
      expect(on(arrowR())).toBeFalse();
    });

    it('T4-2 加一個頁籤並選中它（例如「新增一組」）：新頁籤捲進來，不在箭頭底下', async () => {
      await render({ value: 0 });
      host.items = many(11);
      host.value = 10;
      fixture.detectChanges();
      await frames(3);
      expect(clear(tabs()[10], 40)).toBeTrue();
      expect(on(arrowR())).toBeFalse();
    });

    it('T4-3 元件移除後停止觀察大小', async () => {
      await render({ value: 0 });
      const disconnect = spyOn(ResizeObserver.prototype, 'disconnect').and.callThrough();
      fixture.destroy();
      expect(disconnect).toHaveBeenCalled();
    });

    it('T4-4 頁籤變寬（例如字型載入後）：使用者沒捲過，選中的頁籤再捲進來', async () => {
      await render({ value: 4 });
      expect(clear(selected(), 40)).toBeTrue();
      host.fontSize = 20;
      fixture.detectChanges();
      await frames(4);
      expect(clear(selected(), 40)).withContext(`scrollLeft ${list().scrollLeft}`).toBeTrue();
    });

    it('T4-6 使用者用觸控板、拖曳捲過（不是滾輪）之後頁籤變寬：不動捲動位置', async () => {
      await render({ value: 4 });
      // 手指按下再拖：瀏覽器自己捲（這裡直接改捲動位置代替拖曳）
      list().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
      list().scrollLeft = list().scrollLeft + 30;
      await frames(2);
      const pos = list().scrollLeft;
      host.fontSize = 20;
      fixture.detectChanges();
      await frames(4);
      expect(list().scrollLeft).toBe(pos);
    });

    it('T4-7 內容變短、瀏覽器把捲動位置往回收，不算使用者捲過：之後頁籤變寬，選中的仍再捲進來', async () => {
      await render({ value: 8 });
      const before = list().scrollLeft;
      // 相對目前字級縮小：基準字級不同（例如 CI 的字型）時，前提照樣成立
      host.fontSize -= 3;
      fixture.detectChanges();
      // 瀏覽器先收回捲動位置、發 scroll 事件，下一步才通知大小改變；這裡在通知之前補發 scroll，模擬這個順序
      expect(list().scrollLeft).withContext('前提：捲動位置被收回').toBeLessThan(before);
      list().dispatchEvent(new Event('scroll'));
      await frames(4);
      host.fontSize += 9;
      fixture.detectChanges();
      await frames(4);
      expect(clear(selected(), 40)).withContext(`scrollLeft ${list().scrollLeft}/${max()}`).toBeTrue();
    });

    it('T4-9 瀏覽器自己改了捲動位置（沒有滾輪、手指、按鍵）：不算使用者捲過，之後大小改變仍把選中的捲回來', async () => {
      // 冷載入時版面還沒排完就寫了捲動位置，瀏覽器把它收在當時的盡頭，排完後盡頭變遠：位置跟程式寫的不同，但不是使用者捲的
      await render({ items: many(20), value: 10 });
      list().scrollLeft = 0;
      await frames(2);
      expect(clear(selected(), 40)).withContext('前提：選中的被捲出去了').toBeFalse();
      host.fontSize += 2;
      fixture.detectChanges();
      await frames(4);
      expect(clear(selected(), 40)).withContext(`scrollLeft ${list().scrollLeft}/${max()}`).toBeTrue();
    });

    it('T4-8 捲到盡頭後再加一個頁籤（頁籤列已經撐滿、大小不變）：右箭頭再出現', async () => {
      await render({ value: 0 });
      list().scrollLeft = max();
      await frames(3);
      expect(on(arrowR())).withContext('前提：捲到盡頭').toBeFalse();
      const w = list().clientWidth;
      host.items = many(11);
      fixture.detectChanges();
      await frames(3);
      expect(list().clientWidth).withContext('前提：頁籤列大小不變').toBe(w);
      expect(on(arrowR())).toBeTrue();
    });

    it('T4-5 使用者自己捲過之後頁籤變寬：不動捲動位置', async () => {
      await render({ value: 4 });
      wheel({ deltaY: 30 });
      await frames(2);
      const pos = list().scrollLeft;
      host.fontSize = 20;
      fixture.detectChanges();
      await frames(4);
      expect(list().scrollLeft).toBe(pos);
    });
  });
});
