import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { waitFrames } from '../../testing/coalescing';
import { RadioChipComponent } from './radio-chip.component';

@Component({
  standalone: true,
  imports: [FormsModule, RadioChipComponent],
  template: `<app-radio-chip text="進行中" [showCancel]="true" [(ngModel)]="on" (cancelClick)="cancels = cancels + 1"></app-radio-chip>`,
})
class HostComponent {
  on = true;
  cancels = 0;
}

describe('RadioChipComponent — 取消鈕', () => {
  let fixture: ComponentFixture<HostComponent>;
  const chip = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.chip')!;
  const cancel = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.chip__cancel');
  const settle = async () => { fixture.detectChanges(); await waitFrames(3); fixture.detectChanges(); };

  beforeEach(async () => {
    fixture = TestBed.createComponent(HostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('有報讀名稱，念得出要取消哪一項', () => {
    expect(cancel()!.getAttribute('aria-label')).toBe('取消選取 進行中');
    expect(chip().getAttribute('aria-label')).withContext('標籤本身只念文字，不會連取消鈕的名稱一起念').toBe('進行中');
  });

  it('用鍵盤取消：焦點回到標籤；按住 Enter 的連發不會又選回來，放開再按才會', async () => {
    const enter = (repeat: boolean) => chip().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true }));
    cancel()!.focus();
    cancel()!.click();
    await settle();
    expect(fixture.componentInstance.on).toBeFalse();
    expect(fixture.componentInstance.cancels).toBe(1);
    expect(cancel()).toBeNull();
    expect(document.activeElement).toBe(chip());
    enter(true);
    expect(fixture.componentInstance.on).toBeFalse();
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    enter(false);
    expect(fixture.componentInstance.on).toBeTrue();
  });

  it('報讀軟體取消（detail 是 1，跟滑鼠一樣）：焦點在取消鈕上時交給標籤，不會掉到頁面最外層', async () => {
    cancel()!.focus();
    cancel()!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();
    expect(fixture.componentInstance.on).toBeFalse();
    expect(document.activeElement).toBe(chip());
  });

  it('焦點不在取消鈕上時用滑鼠取消：不移動焦點', async () => {
    cancel()!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();
    expect(fixture.componentInstance.on).toBeFalse();
    expect(document.activeElement).toBe(document.body);
  });
});
