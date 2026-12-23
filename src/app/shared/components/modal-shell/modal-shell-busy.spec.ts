import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimpleChange } from '@angular/core';
import { ModalShellComponent } from './modal-shell.component';

/**
 * busy（2026-12-21，UX-23；本體互動原則 modal.dismissal 的 savingLocked）：送出中全部鎖住。
 * busy 為 true 時按 Esc 不送 escapePress、點遮罩不送 backdropClick（canDismiss 是 true 也一樣）。
 * 卡片不加 aria-busy：卡片裡的報讀區域（例如送出鈕的 loadingLabel，role="status"）有 aria-busy 的祖先時，
 * Firefox 把它標成 container-busy，NVDA 看到就不念（第一輪審查第 2 件）。
 * 預設 false，既有使用處行為不變。卡片裡的 app-modal-close-btn 跟著鎖，見 modal-close-btn-busy.spec.ts。
 */
describe('ModalShellComponent — busy 送出中全部鎖住', () => {
  let fixture: ComponentFixture<ModalShellComponent>;
  let component: ModalShellComponent;

  const card = () => document.querySelector('.modal-card') as HTMLElement;
  const backdrop = () => document.querySelector('.modal-backdrop') as HTMLElement;
  const esc = (): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    document.dispatchEvent(e);
    return e;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ModalShellComponent] }).compileComponents();
    fixture = TestBed.createComponent(ModalShellComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  function open(): void {
    component.isOpen = true;
    component.ngOnChanges({ isOpen: new SimpleChange(false, true, true) });
    fixture.detectChanges();
  }

  function setBusy(v: boolean): void {
    fixture.componentRef.setInput('busy', v);
    fixture.detectChanges();
  }

  it('預設不忙碌：卡片沒有 aria-busy，Esc、點遮罩照常送事件', () => {
    let escapes = 0;
    let clicks = 0;
    component.escapePress.subscribe(() => escapes++);
    component.backdropClick.subscribe(() => clicks++);
    open();
    expect(card().hasAttribute('aria-busy')).toBeFalse();
    esc();
    backdrop().click();
    expect([escapes, clicks]).toEqual([1, 1]);
  });

  it('busy=true 時按 Esc：不送 escapePress，這次按鍵被吞掉（defaultPrevented）', () => {
    let escapes = 0;
    component.escapePress.subscribe(() => escapes++);
    open();
    setBusy(true);
    const e = esc();
    expect(escapes).toBe(0);
    expect(e.defaultPrevented).toBeTrue();
  });

  it('busy=true、canDismiss=true 時點遮罩：不送 backdropClick', () => {
    let clicks = 0;
    component.backdropClick.subscribe(() => clicks++);
    open();
    expect(component.canDismiss).withContext('前提：canDismiss 是 true').toBeTrue();
    setBusy(true);
    backdrop().click();
    expect(clicks).toBe(0);
  });

  it('busy=true 時卡片和它的祖先都沒有 aria-busy（卡片裡的報讀區域才念得出來）', () => {
    open();
    setBusy(true);
    expect(card().closest('[aria-busy="true"]')).toBeNull();
  });

  it('busy 從 true 變 false：Esc、點遮罩恢復送事件', () => {
    let escapes = 0;
    let clicks = 0;
    component.escapePress.subscribe(() => escapes++);
    component.backdropClick.subscribe(() => clicks++);
    open();
    setBusy(true);
    esc();
    backdrop().click();
    setBusy(false);
    esc();
    backdrop().click();
    expect([escapes, clicks]).toEqual([1, 1]);
  });

  it('busy 時按住 Esc、busy 結束時還按著：連發的 Esc 不送 escapePress；放開再按一次才送', () => {
    let escapes = 0;
    component.escapePress.subscribe(() => escapes++);
    open();
    setBusy(true);
    esc();
    setBusy(false);
    const repeat = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, repeat: true });
    document.dispatchEvent(repeat);
    expect(escapes).withContext('連發').toBe(0);
    expect(repeat.defaultPrevented).withContext('連發被吞掉').toBeTrue();
    esc();
    expect(escapes).withContext('重新按一次').toBe(1);
    // 新按的這一次再按住：連發照常送（記號在新按下時就清掉）
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, repeat: true }));
    expect(escapes).withContext('新按下後的連發').toBe(2);
  });

  it('沒鎖過時按住 Esc 的連發：照舊送 escapePress（只擋鎖住期間開始按的）', () => {
    let escapes = 0;
    component.escapePress.subscribe(() => escapes++);
    open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, repeat: true }));
    expect(escapes).toBe(1);
  });

  it('打開前就設 busy=true：一打開就鎖住', () => {
    let escapes = 0;
    component.escapePress.subscribe(() => escapes++);
    fixture.componentRef.setInput('busy', true);
    open();
    esc();
    expect(escapes).toBe(0);
  });

  it('busyLocked 讓卡片裡的元件讀得到目前是否忙碌', () => {
    open();
    expect(component.busyLocked()).toBeFalse();
    setBusy(true);
    expect(component.busyLocked()).toBeTrue();
  });
});
