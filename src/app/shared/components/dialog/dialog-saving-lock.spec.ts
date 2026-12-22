import { ApplicationRef, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DialogComponent } from './dialog.component';

/**
 * 讀取中全部鎖住（2026-12-21，UX-23；本體互動原則 modal.dismissal 的 savingLocked）：
 * 確認送出後請求已經在路上，按取消、按 Esc 都擋不住它，關掉只會讓畫面跟結果對不上。
 * 所以讀取中取消鈕停用（焦點停得到、滑過或鍵盤移到顯示原因）、Esc 不送出 cancel、卡片加 aria-busy。
 */
@Component({
  standalone: true,
  imports: [DialogComponent],
  host: { '(document:keydown)': 'onDocKey($event)' },
  template: `
    <app-dialog class="d1" [isOpen]="open" header="確認" content="內容" [showCancel]="showCancel" [loading]="loading"
                (cancel)="log.push('cancel')" (confirm)="log.push('confirm')"></app-dialog>
    <app-dialog class="d2" [isOpen]="open2" header="第二層" content="內容" [loading]="loading2"
                (cancel)="log2.push('cancel')"></app-dialog>
  `,
})
class SavingLockHostComponent {
  open = false;
  open2 = false;
  showCancel = true;
  loading = false;
  loading2 = false;
  log: string[] = [];
  log2: string[] = [];
  docKeys: string[] = [];
  onDocKey(e: KeyboardEvent): void {
    this.docKeys.push(e.key);
  }
}

describe('DialogComponent — 讀取中全部鎖住', () => {
  let fixture: ComponentFixture<SavingLockHostComponent>;
  let host: SavingLockHostComponent;
  let appRef: ApplicationRef;

  const d1 = () => document.querySelector('app-dialog.d1') as HTMLElement;
  const card = () => d1().querySelector('.dialog-card') as HTMLElement;
  const buttons = () => Array.from(d1().querySelectorAll('.dialog-actions app-button button')) as HTMLButtonElement[];
  const cancelBtn = () => buttons()[0];
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const twoFrames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const esc = (): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    document.dispatchEvent(e);
    return e;
  };

  async function settle(): Promise<void> {
    fixture.detectChanges();
    appRef.tick();
    await wait(0);
    fixture.detectChanges();
    appRef.tick();
    await fixture.whenStable();
  }

  async function open(changes: Partial<SavingLockHostComponent> = {}): Promise<void> {
    Object.assign(host, changes, { open: true });
    await settle();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SavingLockHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(SavingLockHostComponent);
    host = fixture.componentInstance;
    appRef = TestBed.inject(ApplicationRef);
    document.body.appendChild(fixture.nativeElement);
    await settle();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  it('讀取中按 Esc：不送出 cancel，這次按鍵被吞掉（defaultPrevented）', async () => {
    await open({ loading: true });
    const e = esc();
    await settle();
    expect(host.log).toEqual([]);
    expect(e.defaultPrevented).toBeTrue();
  });

  it('讀取中點取消鈕：不送出 cancel；取消鈕是 aria-disabled，不是原生停用', async () => {
    await open({ loading: true });
    const cancel = cancelBtn();
    expect(cancel.getAttribute('aria-disabled')).toBe('true');
    expect(cancel.disabled).withContext('不是原生停用').toBeFalse();
    cancel.click();
    await settle();
    expect(host.log).toEqual([]);
  });

  it('讀取中卡片有 aria-busy="true"；不在讀取中沒有這個屬性', async () => {
    await open();
    expect(card().hasAttribute('aria-busy')).withContext('打開、沒在讀取').toBeFalse();
    host.loading = true;
    await settle();
    expect(card().getAttribute('aria-busy')).toBe('true');
    host.loading = false;
    await settle();
    expect(card().hasAttribute('aria-busy')).withContext('讀取結束').toBeFalse();
  });

  it('讀取結束：取消鈕、Esc 立刻恢復，各送出一次 cancel', async () => {
    await open({ loading: true });
    host.loading = false;
    await settle();
    expect(cancelBtn().hasAttribute('aria-disabled')).toBeFalse();
    cancelBtn().click();
    esc();
    await settle();
    expect(host.log).toEqual(['cancel', 'cancel']);
  });

  it('焦點在取消鈕上時開始讀取：焦點留在取消鈕上', async () => {
    await open();
    cancelBtn().focus();
    expect(document.activeElement).toBe(cancelBtn());
    host.loading = true;
    await settle();
    // 瀏覽器在下一次更新畫面時才把焦點從停用的元素移走：等兩幀再看
    await twoFrames();
    expect(document.activeElement).withContext('焦點留在取消鈕上').toBe(cancelBtn());
  });

  for (const key of ['Enter', ' ']) {
    it(`讀取中焦點在取消鈕上按${key === ' ' ? '空白' : 'Enter'}：不送出 cancel，按鍵不傳到頁面`, async () => {
      await open({ loading: true });
      cancelBtn().focus();
      host.docKeys = [];
      const down = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      cancelBtn().dispatchEvent(down);
      cancelBtn().dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }));
      await settle();
      expect(host.log).toEqual([]);
      expect(host.docKeys).withContext('頁面的 keydown 收不到').toEqual([]);
      expect(down.defaultPrevented).toBeTrue();
    });
  }

  it('讀取中取消鈕的報讀說明是原因文字', async () => {
    await open({ loading: true });
    const ids = (cancelBtn().getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    expect(ids.length).withContext('有 aria-describedby').toBeGreaterThan(0);
    const text = ids.map((id) => document.getElementById(id)?.textContent?.trim() ?? '').join(' ');
    expect(text).toBe('處理中，完成後才能關閉');
  });

  it('沒有取消鈕（showCancel=false）時讀取中按 Esc：不送出 cancel', async () => {
    await open({ showCancel: false, loading: true });
    esc();
    await settle();
    expect(host.log).toEqual([]);
  });

  it('讀取中焦點在取消鈕、原因開著時按 Esc：只收原因，對話框還在、不送出 cancel', async () => {
    await open({ loading: true });
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    cancelBtn().focus();
    const portal = () => document.querySelector('app-tooltip-portal');
    // 提示框延遲出現；輪詢到出現為止（最多 2 秒），不靠固定等待時間
    for (let i = 0; i < 40 && !portal()?.textContent?.trim(); i++) {
      await wait(50);
      fixture.detectChanges();
    }
    expect(portal()?.textContent?.trim()).toBe('處理中，完成後才能關閉');
    cancelBtn().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await settle();
    expect(portal()).withContext('原因收起').toBeNull();
    expect(card()).withContext('對話框還在').not.toBeNull();
    expect(host.log).toEqual([]);
  });

  it('疊兩層、上層讀取中：按 Esc 兩層都不送出 cancel', async () => {
    await open();
    host.open2 = true;
    host.loading2 = true;
    await settle();
    esc();
    await settle();
    expect(host.log2).withContext('上層').toEqual([]);
    expect(host.log).withContext('下層').toEqual([]);
  });

  it('讀取中被關掉（使用端在讀取中把 isOpen 設回 false）：淡出期間取消鈕維持停用、Esc 不送出', async () => {
    await open({ loading: true });
    host.open = false;
    // 不用 settle：它等 whenStable，會一路等到 0.25 秒的淡出結束
    fixture.detectChanges();
    appRef.tick();
    expect(card()?.classList.contains('dialog-card--leaving')).withContext('還在淡出中').toBeTrue();
    expect(cancelBtn().getAttribute('aria-disabled')).withContext('停在關閉當下的讀取中').toBe('true');
    esc();
    cancelBtn().click();
    fixture.detectChanges();
    expect(host.log).toEqual([]);
  });
});
