import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ButtonComponent } from './button.component';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';

/**
 * 停用而且有原因的按鈕放在外殼（app-modal-shell，對話框都建在它上面）裡：
 * 原因開著時第一次按 Esc 只收原因，外殼不送 escapePress（不會跟著關）；原因收起後再按 Esc，外殼才送出（2026-12-16 審查第 7 項）
 */
@Component({
  standalone: true,
  imports: [ModalShellComponent, ButtonComponent],
  template: `
    <app-modal-shell [isOpen]="true" ariaLabel="外殼" (escapePress)="escapes = escapes + 1">
      <app-button class="dr" text="匯入" [disabled]="true" disabledReason="請先選擇來源"></app-button>
    </app-modal-shell>
  `,
})
class ModalHostComponent {
  escapes = 0;
}

describe('ButtonComponent — 停用原因放在外殼裡按 Esc', () => {
  let fixture: ComponentFixture<ModalHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ModalHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(ModalHostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  // 外殼把內容搬到 body，從 document 找
  const btn = () => document.querySelector('app-button.dr button') as HTMLButtonElement;
  const portal = () => document.querySelector('app-tooltip-portal');
  const esc = () => btn().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

  it('第一次 Esc 只收原因、外殼不關；第二次 Esc 外殼才收到', async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    btn().focus();
    await wait(400);
    fixture.detectChanges();
    expect(portal()?.textContent?.trim()).toBe('請先選擇來源');
    esc();
    fixture.detectChanges();
    expect(portal()).toBeNull();
    expect(fixture.componentInstance.escapes).toBe(0);
    esc();
    fixture.detectChanges();
    expect(fixture.componentInstance.escapes).toBe(1);
  });
});
