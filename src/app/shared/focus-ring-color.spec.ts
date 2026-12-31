import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CheckChipComponent } from './components/check-chip/check-chip.component';
import { CheckboxComponent } from './components/checkbox/checkbox.component';
import { InlineConfirmComponent } from './components/inline-confirm/inline-confirm.component';
import { RadioChipComponent } from './components/radio-chip/radio-chip.component';
import { ToggleComponent } from './components/toggle/toggle.component';

/** 這五個元件的焦點框原本是淺藍 #79d1fc，在白底只有 1.70:1（2026-12-31 使用者同意換成深一階的藍） */
@Component({
  standalone: true,
  imports: [CheckChipComponent, CheckboxComponent, InlineConfirmComponent, RadioChipComponent, ToggleComponent],
  template: `
    <app-check-chip data-testid="check-chip" text="甲"></app-check-chip>
    <app-radio-chip data-testid="radio-chip" text="乙"></app-radio-chip>
    <app-checkbox data-testid="checkbox" label="丙"></app-checkbox>
    <app-toggle data-testid="toggle"></app-toggle>
    <app-inline-confirm data-testid="inline-confirm" label="丁" checkLabel="我已確認"></app-inline-confirm>`,
})
class HostComponent {}

describe('勾選、開關類元件的焦點框顏色', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  afterEach(() => { delete document.documentElement.dataset['theme']; });

  for (const [id, sel] of [['check-chip', '.chip'], ['radio-chip', '.chip'], ['checkbox', '.checkbox'], ['toggle', '.toggle-btn'], ['inline-confirm', '.inline-confirm__check']]) {
    it(`${id}：淺色 #2980ab、深色 #4fbaef，2px、離元件 2px`, () => {
      const target = fixture.nativeElement.querySelector(`[data-testid="${id}"] ${sel}`) as HTMLElement;
      target.focus();
      expect(target.matches(':focus-visible')).toBeTrue();
      const look = () => { const s = getComputedStyle(target); return [s.outlineStyle, s.outlineWidth, s.outlineOffset, s.outlineColor]; };
      expect(look()).toEqual(['solid', '2px', '2px', 'rgb(41, 128, 171)']);
      document.documentElement.dataset['theme'] = 'dark';
      expect(look()).toEqual(['solid', '2px', '2px', 'rgb(79, 186, 239)']);
    });
  }
});
