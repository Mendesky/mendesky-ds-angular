import { ApplicationRef, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DialogComponent } from './dialog.component';

/**
 * 讀取中全部鎖住（2026-12-21，UX-23；本體互動原則 modal.dismissal 的 savingLocked）：
 * 確認送出後請求已經在路上，按取消、按 Esc 都擋不住它，關掉只會讓畫面跟結果對不上。
 * 所以讀取中取消鈕停用（焦點停得到、滑過或鍵盤移到顯示原因）、Esc 不送出 cancel。
 * 卡片不加 aria-busy：報讀區域（確認鈕的 loadingLabel，role="status"）有 aria-busy 的祖先時，
 * Firefox 把它標成 container-busy，NVDA 看到就不念（第一輪審查第 2 件）。
 */
@Component({
  standalone: true,
  imports: [DialogComponent],
  host: { '(document:keydown)': 'onDocKey($event)' },
  template: `
    <app-dialog class="d1" [isOpen]="open" header="確認" content="內容" [showCancel]="showCancel" [loading]="loading" [loadingLabel]="loadingLabel"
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
  loadingLabel = '';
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

  it('讀取中念得出 loadingLabel：報讀區域有字，而且沒有任何祖先帶 aria-busy', async () => {
    await open({ loading: true, loadingLabel: '正在刪除' });
    const status = Array.from(card().querySelectorAll('[role="status"]')).find((n) => n.textContent?.trim() === '正在刪除');
    expect(status).withContext('確認鈕的報讀區域有字').toBeTruthy();
    expect(status!.closest('[aria-busy="true"]')).withContext('祖先沒有 aria-busy（Firefox＋NVDA 才念得出來）').toBeNull();
    expect(card().hasAttribute('aria-busy')).withContext('卡片不加 aria-busy').toBeFalse();
  });

  it('讀取中按住 Esc、讀取結束時還按著：連發的 Esc 不送出 cancel；放開再按一次才送出', async () => {
    await open({ loading: true });
    esc();
    host.loading = false;
    await settle();
    const repeat = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, repeat: true });
    document.dispatchEvent(repeat);
    await settle();
    expect(host.log).withContext('連發').toEqual([]);
    expect(repeat.defaultPrevented).withContext('連發被吞掉').toBeTrue();
    esc();
    await settle();
    expect(host.log).withContext('重新按一次').toEqual(['cancel']);
    // 新按的這一次再按住：連發照常送出（記號在新按下時就清掉）
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, repeat: true }));
    await settle();
    expect(host.log).withContext('新按下後的連發').toEqual(['cancel', 'cancel']);
  });

  it('沒鎖過時按住 Esc 的連發：照舊送出 cancel（只擋鎖住期間開始按的）', async () => {
    await open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, repeat: true }));
    await settle();
    expect(host.log).toEqual(['cancel']);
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
    // 模擬前面的測試最後用滑鼠：不管執行順序，起點都一樣
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
    await open({ loading: true });
    // 提示框在 focus 事件當下看「最後一次操作是不是鍵盤」（全域值，前面的測試可能留下滑鼠）。
    // 打開時焦點已經在取消鈕上，直接 focus() 不會再發 focus 事件：先移開、按一下鍵盤，再移回來
    cancelBtn().blur();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    cancelBtn().focus();
    expect(document.activeElement).withContext('焦點回到取消鈕').toBe(cancelBtn());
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

  it('讀取中被關掉（使用端把 isOpen、loading 同時設回 false）：淡出期間停在關閉當下，取消鈕維持停用、Esc 不送出', async () => {
    await open({ loading: true });
    // 同一刻把 loading 也設回 false：淡出期間畫面要停在關閉當下的讀取中，不能跟著變回可按
    host.open = false;
    host.loading = false;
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
