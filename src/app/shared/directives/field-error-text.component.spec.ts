import { Component, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AutocompleteComponent } from '../components/autocomplete/autocomplete.component';
import { ButtonGroupComponent } from '../components/button-group/button-group.component';
import { DatePickerComponent } from '../components/date-picker/date-picker.component';
import { InlineConfirmComponent } from '../components/inline-confirm/inline-confirm.component';
import { InputComponent } from '../components/input/input.component';
import { NumberInputComponent } from '../components/number-input/number-input.component';
import { SelectComponent, SelectOption } from '../components/select/select.component';
import { TemplateEditorComponent } from '../components/template-editor/template-editor.component';
import { TextareaComponent } from '../components/textarea/textarea.component';
import { UploadDropzoneComponent } from '../components/upload-dropzone/upload-dropzone.component';

/**
 * 欄位錯誤的報讀關聯（2026-12-31）：每個表單元件都要
 * - 有錯誤時，控制項的 aria-describedby 指得到錯誤訊息；角色支援時加 aria-invalid="true"。
 * - 沒有錯誤、或停用而不顯示錯誤提示時，兩個屬性都不輸出。
 * - 錯誤文字的報讀區一直都在、平常是空的；不佔版面、不撐出捲動範圍。
 */
interface Case {
  name: string;
  component: Type<unknown>;
  /** 收到焦點的控制項 */
  control: string;
  inputs?: Record<string, unknown>;
  /** 角色支援 aria-invalid（button 不支援） */
  invalid: boolean;
  /** 停用時錯誤提示不顯示的元件 */
  hidesWhenDisabled: boolean;
  /** 控制項原本就有的說明數 */
  ownDescriptions?: number;
}

const OPTIONS: SelectOption[] = [{ value: 'a', label: '甲' }, { value: 'b', label: '乙', status: { label: '已停用' } }];

const CASES: Case[] = [
  { name: 'app-input', component: InputComponent, control: 'input', invalid: true, hidesWhenDisabled: true },
  { name: 'app-textarea', component: TextareaComponent, control: 'textarea', invalid: true, hidesWhenDisabled: true },
  { name: 'app-number-input', component: NumberInputComponent, control: 'input', invalid: true, hidesWhenDisabled: true },
  { name: 'app-select', component: SelectComponent, control: '[role="combobox"]', inputs: { options: OPTIONS }, invalid: true, hidesWhenDisabled: true },
  { name: 'app-select searchable', component: SelectComponent, control: 'input', inputs: { options: OPTIONS, searchable: true }, invalid: true, hidesWhenDisabled: true },
  { name: 'app-autocomplete', component: AutocompleteComponent, control: 'input', invalid: true, hidesWhenDisabled: true },
  { name: 'app-date-picker', component: DatePickerComponent, control: '[role="combobox"]', invalid: true, hidesWhenDisabled: false },
  { name: 'app-button-group', component: ButtonGroupComponent, control: 'button', inputs: { options: OPTIONS }, invalid: false, hidesWhenDisabled: true },
  { name: 'app-upload-dropzone', component: UploadDropzoneComponent, control: '[role="button"]', invalid: false, hidesWhenDisabled: false },
  { name: 'app-inline-confirm', component: InlineConfirmComponent, control: '[role="checkbox"]', inputs: { label: '確認', checkLabel: '我已確認' }, invalid: true, hidesWhenDisabled: false, ownDescriptions: 1 },
  { name: 'app-template-editor', component: TemplateEditorComponent, control: '[role="textbox"]', invalid: true, hidesWhenDisabled: false },
];

const MESSAGE = '請填寫這個欄位';

describe('欄位錯誤的報讀關聯', () => {
  let fixture: ComponentFixture<unknown>;
  let frame: HTMLElement;

  function create(c: Case, inputs: Record<string, unknown> = {}): HTMLElement {
    fixture = TestBed.createComponent(c.component);
    for (const [k, v] of Object.entries({ ...c.inputs, ...inputs })) fixture.componentRef.setInput(k, v);
    frame = document.createElement('div');
    document.body.appendChild(frame);
    frame.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  const region = (): HTMLElement => fixture.nativeElement.querySelector('app-field-error-text');

  /** 控制項的 aria-describedby 指到的文字；指不到元素時丟錯 */
  function descriptions(el: Element): string[] {
    return (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean).map((id) => {
      const target = document.getElementById(id);
      if (!target) throw new Error(`aria-describedby 指到不存在的 ${id}`);
      return target.textContent!.trim();
    });
  }

  afterEach(() => {
    fixture?.destroy();
    frame?.remove();
  });

  for (const c of CASES) {
    describe(c.name, () => {
      it('錯誤出現時指到訊息，改好後拿掉；報讀區是同一個元素', () => {
        const host = create(c);
        const control = host.querySelector(c.control)!;
        const before = region();
        const own = c.ownDescriptions ?? 0;
        expect(before.getAttribute('aria-live')).toBe('polite');
        expect(before.textContent).toBe('');
        expect(control.hasAttribute('aria-invalid')).toBeFalse();
        expect(descriptions(control).length).toBe(own);

        fixture.componentRef.setInput('errorMessage', MESSAGE);
        fixture.detectChanges();
        expect(region()).toBe(before);
        expect(before.textContent).toBe(MESSAGE);
        expect(control.getAttribute('aria-invalid')).toBe(c.invalid ? 'true' : null);
        expect(descriptions(control).length).toBe(own + 1);
        expect(descriptions(control).pop()).toBe(MESSAGE);

        fixture.componentRef.setInput('errorMessage', '');
        fixture.detectChanges();
        expect(before.textContent).toBe('');
        expect(control.hasAttribute('aria-invalid')).toBeFalse();
        expect(descriptions(control).length).toBe(own);
      });

      it('停用時，報讀的訊息跟畫面上的錯誤提示一致', () => {
        create(c, { errorMessage: MESSAGE, disabled: true });
        const shown = !!document.querySelector('app-form-error-portal');
        expect(shown).toBe(!c.hidesWhenDisabled);
        expect(region().textContent).toBe(shown ? MESSAGE : '');
      });

      it('240px 窄欄、可捲動的區塊裡：不改變大小，不撐出捲動範圍', () => {
        const host = create(c, { errorMessage: '這是一段很長的錯誤訊息，'.repeat(20) });
        frame.style.cssText = 'width: 240px; height: 40px; overflow: auto;';
        const measure = () => [host.offsetWidth, host.offsetHeight, frame.scrollWidth, frame.scrollHeight, document.documentElement.scrollHeight];
        const spacer = document.createElement('div');
        spacer.style.height = '3000px';
        frame.prepend(spacer);
        const withText = measure();
        region().style.display = 'none';
        expect(withText).toEqual(measure());
      });
    });
  }

  it('app-select：狀態標記在前、錯誤訊息在後', () => {
    create(CASES[3]);
    (fixture.componentInstance as SelectComponent).writeValue('b');
    fixture.componentRef.setInput('errorMessage', MESSAGE);
    fixture.detectChanges();
    expect(descriptions(fixture.nativeElement.querySelector('[role="combobox"]'))).toEqual(['已停用', MESSAGE]);
  });

  it('app-inline-confirm：只有警示框、沒有訊息時也是 aria-invalid', () => {
    create(CASES[9], { error: true });
    expect(fixture.nativeElement.querySelector('[role="checkbox"]').getAttribute('aria-invalid')).toBe('true');
  });

  it('app-button-group：每顆按鈕都指到訊息；不是 form 型不顯示錯誤，也不念', () => {
    create(CASES[7], { errorMessage: MESSAGE });
    const buttons = Array.from<Element>(fixture.nativeElement.querySelectorAll('button'));
    expect(buttons.map(descriptions)).toEqual([[MESSAGE], [MESSAGE]]);
    fixture.componentRef.setInput('type', 'view');
    fixture.detectChanges();
    expect(region().textContent).toBe('');
    expect(buttons.map(descriptions)).toEqual([[], []]);
  });

  it('同一頁兩個欄位各指到自己的訊息', () => {
    @Component({
      standalone: true,
      imports: [InputComponent],
      template: `<app-input ariaLabel="甲" errorMessage="甲錯了" /><app-input ariaLabel="乙" errorMessage="乙錯了" />`,
    })
    class TwoFields {}
    create({ name: '', component: TwoFields, control: '', invalid: true, hidesWhenDisabled: true });
    const inputs = Array.from<Element>(fixture.nativeElement.querySelectorAll('input'));
    expect(inputs.map(descriptions)).toEqual([['甲錯了'], ['乙錯了']]);
  });
});
