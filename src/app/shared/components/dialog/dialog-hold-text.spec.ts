import { ApplicationRef, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DialogComponent } from './dialog.component';

// ── 淡出期間畫面停在關閉當下（2026-12-08）──────────────────────────────────────
// 使用端常在關閉的同一刻清掉或換掉綁給對話框的字（例如把錯誤訊息設回 null、把模式切回預設），
// 對話框還在播 0.25 秒的淡出，畫面就先變空或換成另一段字。對話框在 isOpen 變 false 那一刻
// 把要顯示的值固定住，淡出結束前都用這份；重新打開（含淡出中重開）才跟著外層。

@Component({
  standalone: true,
  imports: [DialogComponent],
  template: `
    <app-dialog [isOpen]="open" [header]="header" [content]="content" [propClass]="propClass"
                [confirmText]="confirmText" [confirmIcon]="confirmIcon" [showCancel]="showCancel"
                [cancelText]="cancelText" [loading]="loading"></app-dialog>
  `,
})
class HoldTextHostComponent {
  open = false;
  header = '移除標註';
  content = '這個標註底下有 2 則留言。';
  propClass: 'Warning' | 'Normal' = 'Warning';
  confirmText = '確認移除';
  confirmIcon = 'Trash-Del';
  showCancel = true;
  cancelText = '保留';
  loading = false;
}

describe('DialogComponent — 淡出期間畫面停在關閉當下', () => {
  let fixture: ComponentFixture<HoldTextHostComponent>;
  let host: HoldTextHostComponent;
  let appRef: ApplicationRef;

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const dialog = () => document.querySelector('app-dialog') as HTMLElement;
  const card = () => dialog().querySelector('.dialog-card') as HTMLElement | null;
  const title = () => card()!.querySelector('.dialog-header-title')!.textContent!.trim();
  const body = () => card()!.querySelector('.dialog-content')!.textContent!.trim();
  const buttons = () => Array.from(card()!.querySelectorAll('.dialog-actions app-button')) as HTMLElement[];
  const buttonTexts = () => buttons().map((b) => b.textContent!.replace(/\s+/g, ' ').trim());
  const warningIcon = () => card()!.querySelector('app-icon[name="Alert-Info"]');
  const confirmBtn = () => buttons()[buttons().length - 1].querySelector('button') as HTMLButtonElement;

  /** 只做一次變更偵測，不等關閉的計時器 */
  function render(): void {
    fixture.detectChanges();
    appRef.tick();
  }

  async function settle(): Promise<void> {
    render();
    await wait(0);
    render();
    await fixture.whenStable();
  }

  /** 淡出中的前提：卡片還在、而且帶退場 class；不成立時測試直接失敗，不會因為找不到元素而通過 */
  function expectLeaving(): void {
    expect(card()).withContext('淡出期間卡片要還在').not.toBeNull();
    expect(card()!.classList.contains('dialog-card--leaving')).withContext('卡片要帶退場 class').toBeTrue();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HoldTextHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HoldTextHostComponent);
    host = fixture.componentInstance;
    appRef = TestBed.inject(ApplicationRef);
    document.body.appendChild(fixture.nativeElement);
    await settle();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('關閉的同一刻把標題、內文清空：淡出期間仍是關閉當下的字，結束後才移除', async () => {
    host.open = true;
    await settle();
    host.open = false;
    host.header = '';
    host.content = '';
    render();
    expectLeaving();
    expect(title()).toBe('移除標註');
    expect(body()).toBe('這個標註底下有 2 則留言。');
    await wait(300);
    await settle();
    expect(card()).withContext('淡出結束後移除').toBeNull();
  });

  it('關閉的同一刻換成另一段字、按鈕字、取消鈕文字：淡出期間都不換', async () => {
    host.open = true;
    await settle();
    host.open = false;
    host.header = '刪除整串留言';
    host.content = '這串留言中所有人的訊息都會一併永久刪除。';
    host.confirmText = '刪除整串留言';
    host.cancelText = '取消並關閉';
    render();
    expectLeaving();
    expect(title()).toBe('移除標註');
    expect(body()).toBe('這個標註底下有 2 則留言。');
    expect(buttonTexts()).toEqual(['保留', '確認移除']);
  });

  it('關閉的同一刻換 propClass、拿掉取消鈕、換確認鈕圖示：淡出期間外觀不變', async () => {
    host.open = true;
    await settle();
    host.open = false;
    host.propClass = 'Normal';
    host.showCancel = false;
    host.confirmIcon = '';
    render();
    expectLeaving();
    expect(warningIcon()).withContext('仍是 Warning 的圖示').not.toBeNull();
    expect(buttons().length).withContext('取消鈕仍在').toBe(2);
    expect(buttons()[1].querySelector('app-icon')).withContext('確認鈕圖示仍在').not.toBeNull();
  });

  it('讀取中送出後關閉、同一刻讀取結束：淡出期間確認鈕維持關閉當下的讀取狀態', async () => {
    host.open = true;
    host.loading = true;
    await settle();
    host.open = false;
    host.loading = false;
    render();
    expectLeaving();
    expect(confirmBtn().getAttribute('aria-busy')).withContext('仍是讀取中').toBe('true');
  });

  it('關閉後、淡出中的下一次變更偵測才換字：畫面仍是關閉當下的字', async () => {
    host.open = true;
    await settle();
    host.open = false;
    render();
    expectLeaving();
    host.header = '刪除整串留言';
    host.content = '新的內文';
    host.confirmText = '刪除整串留言';
    render();
    expectLeaving();
    expect(title()).toBe('移除標註');
    expect(body()).toBe('這個標註底下有 2 則留言。');
    expect(buttonTexts()).toEqual(['保留', '確認移除']);
  });

  // 按 Enter／空白鍵：app-button 是原生 <button>，瀏覽器把按鍵轉成 click，走的是同一個 onClick → btnClick。
  // 合成的 keydown 事件不會觸發這個轉換，所以這裡用 click 驗，涵蓋按鍵送出的路徑。
  it('淡出中點確認鈕、取消鈕（Enter／空白鍵也是這條路）：都不送出', async () => {
    host.open = true;
    await settle();
    const dlg = fixture.debugElement.query((d) => d.componentInstance instanceof DialogComponent).componentInstance as DialogComponent;
    let confirms = 0;
    let cancels = 0;
    dlg.confirm.subscribe(() => confirms++);
    dlg.cancel.subscribe(() => cancels++);
    // 對照：打開中按得到、會送出（證明下面的「不送出」不是因為點不到）
    confirmBtn().click();
    buttons()[0].querySelector('button')!.click();
    expect([confirms, cancels]).withContext('打開中確認、取消各送出一次').toEqual([1, 1]);
    host.open = false;
    render();
    expectLeaving();
    confirmBtn().click();
    buttons()[0].querySelector('button')!.click();
    render();
    expect(confirms).withContext('淡出中確認不送出').toBe(1);
    expect(cancels).withContext('淡出中取消不送出').toBe(1);
  });

  it('淡出中重新打開並帶新的字：立刻顯示新的字', async () => {
    host.open = true;
    await settle();
    host.open = false;
    render();
    expectLeaving();
    host.open = true;
    host.header = '刪除整串留言';
    host.content = '新的內文';
    host.propClass = 'Normal';
    host.showCancel = false;
    host.loading = true;
    render();
    expect(card()!.classList.contains('dialog-card--leaving')).toBeFalse();
    expect(title()).toBe('刪除整串留言');
    expect(body()).toBe('新的內文');
    expect(warningIcon()).withContext('換成 Normal').toBeNull();
    expect(buttons().length).withContext('取消鈕拿掉').toBe(1);
    expect(confirmBtn().getAttribute('aria-busy')).withContext('讀取中').toBe('true');
    // 等過原本那次關閉的 250ms 計時器：重開時已取消，卡片不能被移除
    await wait(300);
    await settle();
    expect(card()).withContext('重開後卡片留著').not.toBeNull();
    expect(title()).toBe('刪除整串留言');
  });

  it('打開中改字：畫面立刻跟著更新', async () => {
    host.open = true;
    await settle();
    host.content = '載入完成後的內文';
    host.header = '新的標題';
    render();
    expect(title()).toBe('新的標題');
    expect(body()).toBe('載入完成後的內文');
  });

  it('關掉、移除後改字再打開：顯示新的字', async () => {
    host.open = true;
    await settle();
    host.open = false;
    await settle();
    await wait(300);
    await settle();
    expect(card()).toBeNull();
    host.header = '刪除整串留言';
    host.content = '新的內文';
    await settle();
    host.open = true;
    await settle();
    expect(title()).toBe('刪除整串留言');
    expect(body()).toBe('新的內文');
  });
});
