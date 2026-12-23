import { ApplicationRef, Component, getDebugNode } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DialogComponent } from './dialog.component';
import { DatePickerComponent } from '../date-picker/date-picker.component';
import { IconComponent } from '../icon/icon.component';
import { By } from '@angular/platform-browser';
import { ICON_REGISTRY } from '@mendesky/ds';

// ── 對話框關掉後，焦點回到打開前的地方（2026-11-09）──────────────────────────────
// app-dialog 一畫出來就記下「關掉後焦點還給誰」。日期面板開著時，焦點在面板的格子上；
// 面板要在對話框記之前關好、把焦點還給日期按鈕，對話框記到的才是日期按鈕，
// 否則記到即將被移除的格子，關掉後焦點落到 body，用鍵盤的人得從頭找。

@Component({
  standalone: true,
  imports: [DialogComponent, DatePickerComponent],
  template: `
    <button type="button" class="opener">打開提示</button>
    <app-date-picker mode="month"></app-date-picker>
    <app-dialog [isOpen]="dialogOpen" header="提示" content="內容" (cancel)="dialogOpen = false"></app-dialog>
  `,
})
class DialogFocusHostComponent {
  dialogOpen = false;
}

describe('DialogComponent — 關掉後焦點回到打開前的地方', () => {
  let fixture: ComponentFixture<DialogFocusHostComponent>;
  let host: DialogFocusHostComponent;
  let appRef: ApplicationRef;

  const root = () => fixture.nativeElement as HTMLElement;
  const opener = () => root().querySelector('.opener') as HTMLElement;
  const trigger = () => root().querySelector('.dp-trigger') as HTMLElement;
  const panel = () => document.querySelector('app-date-panel');
  const dialogEl = () => document.querySelector('app-dialog') as HTMLElement;
  const active = () => document.activeElement as HTMLElement | null;

  async function settle(): Promise<void> {
    fixture.detectChanges();
    appRef.tick();
    await new Promise((r) => setTimeout(r, 0));
    fixture.detectChanges();
    appRef.tick();
    await fixture.whenStable();
  }

  /** 關掉對話框，等退場動畫（250ms）結束、對話框從畫面移除 */
  async function closeDialog(): Promise<void> {
    host.dialogOpen = false;
    await settle();
    await new Promise((r) => setTimeout(r, 300));
    await settle();
    expect(dialogEl().querySelector('.dialog-card')).withContext('對話框已移除').toBeNull();
  }

  async function openPanel(): Promise<void> {
    trigger().focus();
    trigger().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await settle();
    expect(panel()).withContext('面板有打開').not.toBeNull();
    expect(panel()!.contains(active())).withContext('前提：焦點在面板裡').toBeTrue();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DialogFocusHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(DialogFocusHostComponent);
    host = fixture.componentInstance;
    appRef = TestBed.inject(ApplicationRef);
    document.body.appendChild(fixture.nativeElement);
    await settle();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('日期面板開著時打開對話框，再關掉 → 焦點回到日期按鈕', async () => {
    await openPanel();

    host.dialogOpen = true;
    await settle();
    expect(dialogEl().contains(active())).withContext('對話框接手焦點').toBeTrue();

    await closeDialog();
    expect(active()).withContext('焦點回到日期按鈕，不是 body').toBe(trigger());
  });

  it('日期面板開著時打開對話框 → 面板關閉，日期按鈕不再標成展開', async () => {
    await openPanel();

    host.dialogOpen = true;
    await settle();

    expect(panel()).toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    await closeDialog();
  });

  it('從按鈕打開對話框，再關掉 → 焦點回到那個按鈕', async () => {
    opener().focus();

    host.dialogOpen = true;
    await settle();
    expect(dialogEl().contains(active())).withContext('對話框接手焦點').toBeTrue();

    await closeDialog();
    expect(active()).toBe(opener());
  });

  it('打開後只做一次變更偵測、等穩定 → 焦點已經在對話框裡', async () => {
    // 使用端測試常見的寫法（例：mendesky-web 批註面板的刪除確認），不另外多跑變更偵測。
    opener().focus();

    host.dialogOpen = true;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(dialogEl().contains(active())).toBeTrue();
    await closeDialog();
  });
});

/** 規格測試用：兩個對話框，第二個疊在第一個上面 */
@Component({
  standalone: true,
  imports: [DialogComponent],
  template: `
    <app-dialog class="d1" [isOpen]="open" [header]="header" [content]="content" [propClass]="propClass"
                [confirmIcon]="confirmIcon" [showCancel]="showCancel" [loading]="loading"
                (cancel)="log.push('cancel')" (confirm)="log.push('confirm')"></app-dialog>
    <app-dialog class="d2" [isOpen]="open2" header="第二層" content="內容"
                (cancel)="log2.push('cancel')"></app-dialog>
  `,
})
class DialogSpecHostComponent {
  open = false;
  open2 = false;
  header = '確認';
  content = '內容';
  propClass: 'Warning' | 'Normal' = 'Warning';
  confirmIcon = 'Trash-Del';
  showCancel = true;
  loading = false;
  log: string[] = [];
  log2: string[] = [];
}

/**
 * 本體規格 dialog.ts 的「部位」「狀態」「無障礙」「可以這樣做」「不要這樣做」寫明的畫面與行為。
 * 關掉後焦點回到打開前的元素，由上面的區塊鎖住。
 */
describe('DialogComponent — 規格寫明的部位、狀態與報讀', () => {
  let fixture: ComponentFixture<DialogSpecHostComponent>;
  let host: DialogSpecHostComponent;
  let appRef: ApplicationRef;

  const d1 = () => document.querySelector('app-dialog.d1') as HTMLElement;
  const card = () => d1().querySelector('.dialog-card') as HTMLElement;
  const buttons = () => Array.from(d1().querySelectorAll('.dialog-actions app-button button')) as HTMLButtonElement[];
  const css = (el: Element) => getComputedStyle(el);
  const rgb = (c: string) => c.match(/\d+(\.\d+)?/g)!.map(Number);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
  const finishAnimations = (el: Element) => el.getAnimations().forEach((a) => a.finish());

  async function settle(): Promise<void> {
    fixture.detectChanges();
    appRef.tick();
    await wait(0);
    fixture.detectChanges();
    appRef.tick();
    await fixture.whenStable();
  }

  async function open(changes: Partial<DialogSpecHostComponent> = {}): Promise<void> {
    Object.assign(host, changes, { open: true });
    await settle();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DialogSpecHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(DialogSpecHostComponent);
    host = fixture.componentInstance;
    appRef = TestBed.inject(ApplicationRef);
    document.body.appendChild(fixture.nativeElement);
    await settle();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('遮罩：搬到頁面最外層、蓋住整個畫面；點遮罩不會關閉', async () => {
    await open();
    expect(d1().parentElement).toBe(document.body);
    const overlay = d1().querySelector('.dialog-overlay') as HTMLElement;
    expect(css(overlay).position).toBe('fixed');
    expect(css(overlay).zIndex).toBe('1000');
    const r = overlay.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    expect([r.left, r.top, r.width, r.height]).toEqual([0, 0, vw, vh]);
    const backdrop = d1().querySelector('.dialog-backdrop') as HTMLElement;
    expect(css(backdrop).backgroundColor).withContext('黑色 20%').toBe('rgba(0, 0, 0, 0.2)');
    expect(css(backdrop).backdropFilter).withContext('Dual-Blur 表').toBe('blur(8px)');
    backdrop.click();
    await settle();
    await wait(300);
    expect(host.log).toEqual([]);
    expect(card()).not.toBeNull();
  });

  it('卡片：在畫面正中，寬 320、圓角 10、白色 80%；左右至少留 16、上下至少留 24', async () => {
    await open();
    finishAnimations(card());
    const r = card().getBoundingClientRect();
    expect(r.width).toBe(320);
    expect(Math.abs(r.left + r.width / 2 - document.documentElement.clientWidth / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.top + r.height / 2 - document.documentElement.clientHeight / 2)).toBeLessThanOrEqual(1);
    expect(css(card()).borderTopLeftRadius).toBe('10px');
    expect(css(card()).backgroundColor).toBe('rgba(255, 255, 255, 0.8)');
    expect(css(card()).backdropFilter).withContext('Dual-Blur 表').toBe('blur(10px)');
    expect(css(card()).maxWidth).toBe(`${window.innerWidth - 32}px`);
  });

  it('卡片：內容太高時卡片裡面捲動，上下至少各留 24', async () => {
    await open({ content: Array.from({ length: 80 }, (_, i) => `第 ${i + 1} 行`).join('\n') });
    finishAnimations(card());
    const r = card().getBoundingClientRect();
    expect(r.height).toBeLessThanOrEqual(window.innerHeight - 48);
    expect(r.top).toBeGreaterThanOrEqual(24 - 1);
    expect(css(card()).overflowY).toBe('auto');
    expect(card().scrollHeight).toBeGreaterThan(card().clientHeight);
  });

  /**
   * 量標題圖示畫出來的形狀：最大的是外圈，其餘兩個裡高的是直線、矮的是點。
   * 點在直線下面 = 驚嘆號；點在直線上面 = i。
   * 位置一律量外圈（畫出來的圖形），不量外層的 span：圖示本身被位移時，span 不會跟著動。
   */
  function headerGlyph() {
    const icon = d1().querySelector('.dialog-header-icon') as HTMLElement;
    const shapes = Array.from(icon.querySelectorAll('svg circle, svg path')).map((el) => ({ el, r: el.getBoundingClientRect() }));
    shapes.sort((a, b) => b.r.height - a.r.height);
    const [ring, bar, dot] = shapes;
    const mid = (r: DOMRect) => r.top + r.height / 2;
    return {
      icon,
      count: shapes.length,
      ring: ring.r,
      ringMid: { x: ring.r.left + ring.r.width / 2, y: mid(ring.r) },
      appIcons: Array.from(icon.querySelectorAll('app-icon')) as HTMLElement[],
      dotBelowBar: mid(dot.r) > mid(bar.r),
      inkColors: new Set(shapes.map(({ el }) => (css(el).fill !== 'none' ? css(el).fill : css(el).stroke))),
      svgs: icon.querySelectorAll('svg').length,
      hidden: Array.from(icon.querySelectorAll('svg')).every((s) => s.getAttribute('aria-hidden') === 'true'),
    };
  }

  it('標題列：Warning 的圖示是圓圈驚嘆號（點在直線下面），顏色跟標題一樣', async () => {
    await open({ propClass: 'Warning' });
    finishAnimations(card());
    const g = headerGlyph();
    const title = d1().querySelector('.dialog-header-title') as HTMLElement;
    expect(g.svgs).withContext('只有一個圖示').toBe(1);
    expect(g.count).withContext('外圈、直線、點').toBe(3);
    expect(g.dotBelowBar).withContext('點在直線下面').toBeTrue();
    expect(g.inkColors).withContext('畫出來的顏色').toEqual(new Set([css(title).color]));
    // 形狀對了還不夠：別的圖示也可能剛好是「圈 + 直線 + 點」。鎖住圖示名稱和畫出來的路徑。
    expect(g.appIcons.length).withContext('用 app-icon 畫').toBe(1);
    expect(getDebugNode(g.appIcons[0])!.injector.get(IconComponent).name).withContext('圖示名稱').toBe('Alert-Info');
    const drawn = g.appIcons[0].querySelector('svg')!.innerHTML;
    const paths = Array.from(ICON_REGISTRY['Alert-Info'].matchAll(/ d="([^"]+)"/g), (m) => m[1]);
    expect(paths.length).toBe(3);
    for (const d of paths) expect(drawn).withContext('畫出 Alert-Info 的路徑').toContain(d);
  });

  it('標題列：Normal 的圖示是圓圈 i（點在直線上面），顏色跟標題一樣', async () => {
    await open({ propClass: 'Normal' });
    finishAnimations(card());
    const g = headerGlyph();
    const title = d1().querySelector('.dialog-header-title') as HTMLElement;
    expect(g.svgs).withContext('只有一個圖示').toBe(1);
    expect(g.count).withContext('外圈、點、直線').toBe(3);
    expect(g.dotBelowBar).withContext('點在直線上面').toBeFalse();
    expect(g.inkColors).withContext('畫出來的顏色').toEqual(new Set([css(title).color]));
    expect(g.appIcons.length).withContext('Normal 不用 app-icon，是元件自己畫的圓圈 i').toBe(0);
  });

  it('標題列：開著的時候換 propClass，圖示跟著換；兩種圖示一樣大、位置一樣，都不念', async () => {
    await open({ propClass: 'Warning' });
    finishAnimations(card());
    const title = d1().querySelector('.dialog-header-title') as HTMLElement;
    const w = headerGlyph();
    const wBox = w.icon.getBoundingClientRect();
    const wTitle = title.getBoundingClientRect();
    const titleMid = wTitle.top + wTitle.height / 2;
    expect(w.hidden).withContext('Warning 圖示不念').toBeTrue();

    host.propClass = 'Normal';
    await settle();
    const n = headerGlyph();
    const nBox = n.icon.getBoundingClientRect();
    expect(n.dotBelowBar).withContext('換成圓圈 i').toBeFalse();
    expect(n.hidden).withContext('Normal 圖示不念').toBeTrue();
    for (const [label, box, g] of [['Warning', wBox, w], ['Normal', nBox, n]] as const) {
      expect([box.width, box.height]).withContext(`${label} 圖示區 24×24`).toEqual([24, 24]);
      // 量畫出來的外圈，不量 span：圖示被往下推 3px，span 還在原地
      expect(Math.abs(g.ringMid.y - titleMid)).withContext(`${label} 外圈跟標題垂直置中`).toBeLessThanOrEqual(1);
    }
    expect(Math.abs(n.ringMid.x - w.ringMid.x)).withContext('兩個外圈的水平中心差').toBeLessThanOrEqual(1);
    expect(Math.abs(n.ringMid.y - w.ringMid.y)).withContext('兩個外圈的垂直中心差').toBeLessThanOrEqual(1);
    expect(title.getBoundingClientRect().left).withContext('標題位置不動').toBe(wTitle.left);
    // 外圈的大小差不到 2px，看起來是同一套圖示
    expect(Math.abs(n.ring.width - w.ring.width)).withContext('外圈大小差').toBeLessThanOrEqual(2);
  });

  it('標題列：標題 16px、字重 500、不換行，下面一條分隔線', async () => {
    await open();
    finishAnimations(card());
    const title = d1().querySelector('.dialog-header-title') as HTMLElement;
    expect(css(title).fontSize).toBe('16px');
    expect(css(title).fontWeight).toBe('500');
    expect(css(title).whiteSpace).toBe('nowrap');
    const divider = d1().querySelector('.dialog-divider') as HTMLElement;
    expect(divider.getBoundingClientRect().height).toBe(1);
    expect(divider.getBoundingClientRect().top).toBeGreaterThan(title.getBoundingClientRect().bottom);
  });

  for (const propClass of ['Warning', 'Normal'] as const) {
    it(`標題列：${propClass} 標題太長時，圖示不被擠小`, async () => {
      await open({ propClass, header: '這是一個非常非常非常非常非常非常非常非常長的對話框標題' });
      finishAnimations(card());
      const box = (d1().querySelector('.dialog-header-icon') as HTMLElement).getBoundingClientRect();
      expect([box.width, box.height]).toEqual([24, 24]);
      expect(headerGlyph().ring.width).withContext('外圈沒被壓扁').toBeGreaterThanOrEqual(20);
    });

    it(`標題列：${propClass} 讀取中，圖示不變`, async () => {
      await open({ propClass });
      finishAnimations(card());
      const before = headerGlyph();
      host.loading = true;
      await settle();
      const after = headerGlyph();
      expect(after.dotBelowBar).toBe(before.dotBelowBar);
      expect(after.ringMid).withContext('外圈位置').toEqual(before.ringMid);
    });
  }

  it('不要這樣做：標題太長不換行，超出卡片的部分被切掉', async () => {
    await open({ header: '這是一個非常非常非常非常非常非常非常非常長的對話框標題' });
    finishAnimations(card());
    const title = d1().querySelector('.dialog-header-title') as HTMLElement;
    expect(title.getBoundingClientRect().height).toBeLessThan(30);
    expect(title.getBoundingClientRect().right).toBeGreaterThan(card().getBoundingClientRect().right);
    expect(css(card()).overflowX).toBe('hidden');
  });

  it('內容：16px、行高 22；只當純文字顯示，換行照樣換行', async () => {
    await open({ content: '<b>粗體</b>\n第二行' });
    finishAnimations(card());
    const content = d1().querySelector('.dialog-content') as HTMLElement;
    expect(css(content).fontSize).toBe('16px');
    expect(css(content).lineHeight).toBe('22px');
    expect(content.querySelector('b')).toBeNull();
    expect(content.textContent).toContain('<b>粗體</b>');
    expect(content.getBoundingClientRect().height).toBe(44);
  });

  it('按鈕列：取消在左、確認在右、一樣寬；Warning 紅色帶 confirmIcon（預設垃圾桶）', async () => {
    await open({ confirmIcon: 'Alert-Info' });
    const [cancel, confirm] = buttons();
    expect(buttons().length).toBe(2);
    expect(cancel.textContent).toContain('取消並關閉');
    expect(cancel.getBoundingClientRect().right).toBeLessThanOrEqual(confirm.getBoundingClientRect().left);
    expect(Math.abs(cancel.getBoundingClientRect().width - confirm.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
    expect(css(confirm).backgroundColor).toBe('rgb(255, 115, 115)');
    // 只數按鈕列裡的圖示；標題列的圖示另外測
    const iconIn = (sel: string) => fixture.debugElement.query(By.css(`${sel} .dialog-actions`)).queryAll(By.directive(IconComponent));
    expect(iconIn('app-dialog.d1').map((d) => d.componentInstance.name)).withContext('照 confirmIcon 換').toEqual(['Alert-Info']);
    host.confirmIcon = '';
    await settle();
    expect(buttons()[1].querySelector('app-icon')).withContext('confirmIcon 空字串不帶圖示').toBeNull();
    host.open2 = true;
    await settle();
    expect(iconIn('app-dialog.d2').map((d) => d.componentInstance.name)).withContext('沒設 confirmIcon 預設垃圾桶').toEqual(['Trash-Del']);
  });

  it('按鈕列：Normal 確認鈕是藍色、沒有圖示，confirmIcon 不起作用', async () => {
    await open({ propClass: 'Normal', confirmIcon: 'Trash-Del' });
    const confirm = buttons()[1];
    const [r, , b] = rgb(css(confirm).backgroundColor);
    expect(b).toBeGreaterThan(r);
    expect(confirm.querySelector('app-icon')).toBeNull();
  });

  it('按鈕列：showCancel 設成 false 只剩確認鈕，佔滿整列', async () => {
    await open({ showCancel: false });
    expect(buttons().length).toBe(1);
    const actions = d1().querySelector('.dialog-actions') as HTMLElement;
    expect(Math.abs(buttons()[0].getBoundingClientRect().width - actions.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
  });

  it('打開：遮罩和卡片 0.3 秒淡入，卡片從下方 12px、96% 放大到原尺寸', async () => {
    await open();
    const anim = card().getAnimations()[0] as CSSAnimation;
    expect(anim.animationName).toMatch(/dialogCardIn$/);
    expect(anim.effect!.getTiming().duration).toBe(300);
    const frames = (anim.effect as KeyframeEffect).getKeyframes();
    expect(frames[0]['opacity']).toBe('0');
    expect(frames[0]['transform']).toBe('translateY(12px) scale(0.96)');
    expect(frames[frames.length - 1]['transform']).toBe('translateY(0px) scale(1)');
    const backdropAnim = (d1().querySelector('.dialog-backdrop') as HTMLElement).getAnimations()[0];
    expect(backdropAnim.effect!.getTiming().duration).toBe(300);
    expect((backdropAnim.effect as KeyframeEffect).getKeyframes()[0]['opacity']).toBe('0');
  });

  it('關閉：0.25 秒淡出、往下 8px，遮罩一起淡出，結束後才移除', async () => {
    await open();
    finishAnimations(card());
    host.open = false;
    // 不用 settle：它會等關閉的計時器跑完，就量不到「0.2 秒時還在」
    fixture.detectChanges();
    appRef.tick();
    expect(card()).withContext('動畫期間還在').not.toBeNull();
    const anim = card().getAnimations().find((a) => (a as CSSAnimation).animationName.endsWith('dialogCardOut'))!;
    expect(anim).toBeDefined();
    expect(anim.effect!.getTiming().duration).toBe(250);
    const frames = (anim.effect as KeyframeEffect).getKeyframes();
    expect(frames[frames.length - 1]['opacity']).toBe('0');
    expect(frames[frames.length - 1]['transform']).toBe('translateY(8px) scale(0.97)');
    const backdrop = d1().querySelector('.dialog-backdrop') as HTMLElement;
    const backdropOut = backdrop.getAnimations().find((a) => a.effect!.getTiming().duration === 250)!;
    expect(backdropOut).toBeDefined();
    const bFrames = (backdropOut.effect as KeyframeEffect).getKeyframes();
    expect(bFrames[bFrames.length - 1]['opacity']).toBe('0');
    await wait(200);
    // 先跑一次變更偵測，計時器已經把卡片拿掉的話，畫面才會跟著更新
    fixture.detectChanges();
    expect(card()).withContext('0.2 秒時還在').not.toBeNull();
    await wait(100);
    await settle();
    expect(card()).withContext('0.3 秒時已移除').toBeNull();
  });

  it('讀取中：焦點在確認鈕上時留在確認鈕上；確認鈕的名稱還是確認的文字', async () => {
    await open();
    buttons()[1].focus();
    expect(document.activeElement).toBe(buttons()[1]);
    host.loading = true;
    await settle();
    // 瀏覽器在下一次更新畫面時才把焦點從停用的元素移走：等兩幀再看
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const confirm = buttons()[1];
    expect(confirm.disabled).withContext('不是原生停用').toBeFalse();
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    expect(confirm.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).withContext('焦點留在確認鈕上').toBe(confirm);
    for (const attr of ['aria-label', 'aria-labelledby']) {
      expect(confirm.hasAttribute(attr)).withContext(attr).toBeFalse();
    }
    const readable = Array.from(confirm.querySelectorAll('*')).filter((el) => !el.closest('[aria-hidden="true"]'));
    const text = readable.flatMap((el) => Array.from(el.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent!.trim()));
    const own = Array.from(confirm.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent!.trim());
    expect([...own, ...text].join('')).withContext('名稱是確認的文字，轉圈不念').toBe('確認封存');
    expect(confirm.querySelector('app-spinner')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('關閉後焦點回到打開前的元素；那個元素已經不在頁面上時，焦點掉到頁面最上面', async () => {
    const opener = document.createElement('button');
    opener.textContent = '刪除這一列';
    document.body.appendChild(opener);
    opener.focus();
    await open();
    expect(d1().contains(document.activeElement)).toBeTrue();
    opener.remove();
    host.open = false;
    await settle();
    await wait(300);
    await settle();
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('讀取中：確認鈕換成轉圈、不能按，點了不送出；取消鈕、Esc 也都不送出 cancel', async () => {
    await open({ loading: true });
    const [cancel, confirm] = buttons();
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    expect(confirm.querySelector('app-spinner')).not.toBeNull();
    expect(confirm.querySelector('app-icon')).toBeNull();
    expect(Array.from(confirm.querySelectorAll('.btn__text')).filter((el) => !el.classList.contains('btn__sr')).length)
      .withContext('看得到的字收起來').toBe(0);
    confirm.click();
    expect(host.log).toEqual([]);
    // 讀取中全部鎖住（UX-23）：取消鈕 aria-disabled、焦點停得到；細節見 dialog-saving-lock.spec.ts
    expect(cancel.disabled).withContext('不是原生停用').toBeFalse();
    expect(cancel.getAttribute('aria-disabled')).toBe('true');
    cancel.click();
    esc();
    expect(host.log).toEqual([]);
  });

  it('Esc 送出 cancel；疊了兩層時只有最上層回應', async () => {
    await open();
    esc();
    expect(host.log).toEqual(['cancel']);
    host.open2 = true;
    await settle();
    esc();
    expect(host.log2).toEqual(['cancel']);
    expect(host.log).toEqual(['cancel']);
  });

  it('Tab、Shift+Tab 只在對話框裡循環', async () => {
    await open();
    const [cancel, confirm] = buttons();
    const anchors = Array.from(d1().querySelectorAll('.cdk-focus-trap-anchor')) as HTMLElement[];
    expect(anchors.length).toBe(2);
    anchors[1].focus();
    expect(document.activeElement).withContext('從最後一顆再 Tab').toBe(cancel);
    anchors[0].focus();
    expect(document.activeElement).withContext('從第一顆再 Shift+Tab').toBe(confirm);
  });

  it('打開時焦點在第一顆按鈕：有取消鈕是取消鈕，沒有是確認鈕', async () => {
    await open();
    expect(document.activeElement).toBe(buttons()[0]);
    expect(buttons()[0].textContent).toContain('取消並關閉');
    host.open = false;
    await settle();
    await wait(300);
    await settle();
    await open({ showCancel: false });
    expect(document.activeElement).toBe(buttons()[0]);
    expect(buttons()[0].textContent).toContain('確認封存');
  });

  it('卡片是 role="dialog"、aria-modal="true"，沒有 aria-labelledby、aria-describedby', async () => {
    await open();
    expect(card().getAttribute('role')).toBe('dialog');
    expect(card().getAttribute('aria-modal')).toBe('true');
    expect(card().hasAttribute('aria-labelledby')).toBeFalse();
    expect(card().hasAttribute('aria-describedby')).toBeFalse();
    expect(card().hasAttribute('aria-label')).toBeFalse();
  });

  it('可以這樣做：對話框自己不會關，按確認、取消、Esc 都只送出事件', async () => {
    await open();
    const [cancel, confirm] = buttons();
    confirm.click();
    cancel.click();
    esc();
    await settle();
    await wait(300);
    await settle();
    expect(host.log).toEqual(['confirm', 'cancel', 'cancel']);
    expect(card()).not.toBeNull();
  });

  it('不要這樣做：showCancel 設成 false 時，Esc 仍送出 cancel', async () => {
    await open({ showCancel: false });
    esc();
    expect(host.log).toEqual(['cancel']);
  });
});
