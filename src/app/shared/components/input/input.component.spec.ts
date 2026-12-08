import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, SimpleChange } from '@angular/core';
import { InputComponent } from './input.component';
import { FieldComponent } from '../field/field.component';

describe('InputComponent', () => {
  let fixture: ComponentFixture<InputComponent>;
  let component: InputComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InputComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(InputComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('@Output() blur', () => {
    it('失去焦點時 emit 當前空字串（初始值）', () => {
      const emitted: string[] = [];
      component.blur.subscribe(v => emitted.push(v));

      const inputEl: HTMLInputElement = fixture.nativeElement.querySelector('.input-field');
      inputEl.dispatchEvent(new Event('blur'));
      fixture.detectChanges();

      expect(emitted.length).toBe(1);
      expect(emitted[0]).toBe('');
    });

    it('使用者輸入後失去焦點時 emit 最新字串值', () => {
      const emitted: string[] = [];
      component.blur.subscribe(v => emitted.push(v));

      const inputEl: HTMLInputElement = fixture.nativeElement.querySelector('.input-field');
      inputEl.value = '天母西路 1 號';
      inputEl.dispatchEvent(new Event('input'));
      inputEl.dispatchEvent(new Event('blur'));
      fixture.detectChanges();

      expect(emitted.length).toBe(1);
      expect(emitted[0]).toBe('天母西路 1 號');
    });

    it('initialValue 設定後失去焦點時 emit 初始字串', () => {
      component.initialValue = '忠孝東路四段';
      component.ngOnChanges({ initialValue: new SimpleChange(null, '忠孝東路四段', false) });
      fixture.detectChanges();

      const emitted: string[] = [];
      component.blur.subscribe(v => emitted.push(v));

      const inputEl: HTMLInputElement = fixture.nativeElement.querySelector('.input-field');
      inputEl.dispatchEvent(new Event('blur'));
      fixture.detectChanges();

      expect(emitted.length).toBe(1);
      expect(emitted[0]).toBe('忠孝東路四段');
    });

    it('blur 不影響 valueChange — blur 時不觸發 valueChange', () => {
      const valueChangeEmitted: string[] = [];
      component.valueChange.subscribe(v => valueChangeEmitted.push(v));

      const inputEl: HTMLInputElement = fixture.nativeElement.querySelector('.input-field');
      inputEl.dispatchEvent(new Event('blur'));
      fixture.detectChanges();

      expect(valueChangeEmitted.length).toBe(0);
    });
  });
});

// ── 報讀名稱與憑證欄位（2026-10-28）──────────────────────────────────────

@Component({
  standalone: true,
  imports: [FieldComponent, InputComponent],
  template: `
    <app-field [label]="label" [required]="required">
      <app-input [ariaLabel]="ariaLabel" placeholder="請輸入帳號"></app-input>
    </app-field>
  `,
})
class FieldHostComponent {
  label = '帳號';
  required = false;
  ariaLabel = '';
}

describe('InputComponent — 報讀名稱', () => {
  let fixture: ComponentFixture<FieldHostComponent>;
  let host: FieldHostComponent;

  const root = () => fixture.nativeElement as HTMLElement;
  const field = () => root().querySelector('input.input-field') as HTMLInputElement;
  /** aria-labelledby 指到的元素文字；沒有 aria-labelledby 時是 null */
  const labelledText = (): string | null => {
    const ids = field().getAttribute('aria-labelledby');
    if (ids === null) return null;
    return ids.split(/\s+/).map(id => root().querySelector(`[id="${id}"]`)?.textContent?.trim() ?? '').join(' ');
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FieldHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(FieldHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('放在有標題的 app-field 裡 → 內層 input 的 aria-labelledby 指到標題「帳號」，外框沒有', () => {
    expect(labelledText()).toBe('帳號');
    expect(field().hasAttribute('aria-label')).toBeFalse();
    expect(root().querySelector('app-input')!.hasAttribute('aria-labelledby')).toBeFalse();
  });

  it('同時設 ariaLabel → 只輸出 aria-label，不輸出 aria-labelledby', () => {
    host.ariaLabel = '登入帳號';
    fixture.detectChanges();
    expect(field().getAttribute('aria-label')).toBe('登入帳號');
    expect(field().hasAttribute('aria-labelledby')).toBeFalse();
  });

  it('欄位標題改字 → 名稱跟著變；改成空字串 → aria-labelledby 消失', () => {
    host.label = '甲';
    fixture.detectChanges();
    expect(labelledText()).toBe('甲');

    host.label = '乙';
    fixture.detectChanges();
    expect(labelledText()).toBe('乙');

    host.label = '';
    fixture.detectChanges();
    expect(field().hasAttribute('aria-labelledby')).toBeFalse();
  });

  it('欄位標題一開始是空的、之後才載入 → aria-labelledby 跟著出現', () => {
    host.label = '';
    fixture.detectChanges();
    expect(field().hasAttribute('aria-labelledby')).toBeFalse();

    host.label = '帳號';
    fixture.detectChanges();
    expect(labelledText()).toBe('帳號');
  });

  it('欄位必填 → aria-required="true"；非必填 → 沒有這個屬性', () => {
    expect(field().hasAttribute('aria-required')).toBeFalse();
    host.required = true;
    fixture.detectChanges();
    expect(field().getAttribute('aria-required')).toBe('true');
    host.required = false;
    fixture.detectChanges();
    expect(field().hasAttribute('aria-required')).toBeFalse();
  });

  it('沒有欄位、ariaLabel 只有空白 → aria-label 與 aria-labelledby 都不輸出', () => {
    const solo = TestBed.createComponent(InputComponent);
    solo.componentRef.setInput('ariaLabel', '   ');
    solo.detectChanges();
    const el = (solo.nativeElement as HTMLElement).querySelector('input.input-field')!;
    expect(el.hasAttribute('aria-label')).toBeFalse();
    expect(el.hasAttribute('aria-labelledby')).toBeFalse();
  });
});

/** 自己寫的元件，模板裡用了 app-input（例如 DS 的 app-inline-add） */
@Component({
  selector: 'test-wrapped-input',
  standalone: true,
  imports: [InputComponent],
  template: `<app-input placeholder="輸入後按 Enter"></app-input>`,
})
class WrappedInputComponent {}

@Component({
  standalone: true,
  imports: [FieldComponent, WrappedInputComponent],
  template: `
    <app-field label="前所資訊及更換原因" [required]="true">
      <test-wrapped-input></test-wrapped-input>
    </app-field>
  `,
})
class WrappedHostComponent {}

@Component({
  standalone: true,
  imports: [FieldComponent, InputComponent],
  template: `
    <app-field label="帳號" [required]="true">
      @if (show) {
        <app-input placeholder=""></app-input>
      }
    </app-field>
  `,
})
class ConditionalHostComponent {
  show = true;
}

describe('InputComponent — 欄位標題只連同一個模板裡的輸入框', () => {
  it('不連到外層欄位的標題，也不標必填（只有直接寫在 app-field 裡的才連）', async () => {
    await TestBed.configureTestingModule({ imports: [WrappedHostComponent] }).compileComponents();
    const f = TestBed.createComponent(WrappedHostComponent);
    f.detectChanges();
    const el = (f.nativeElement as HTMLElement).querySelector('input.input-field')!;
    expect(el.hasAttribute('aria-labelledby')).toBeFalse();
    expect(el.hasAttribute('aria-required')).toBeFalse();
  });

  it('寫在同一個模板的 @if 裡 → 照樣連到欄位標題、標必填', async () => {
    await TestBed.configureTestingModule({ imports: [ConditionalHostComponent] }).compileComponents();
    const f = TestBed.createComponent(ConditionalHostComponent);
    f.detectChanges();
    const root = f.nativeElement as HTMLElement;
    const el = root.querySelector('input.input-field')!;
    const title = root.querySelector('#' + el.getAttribute('aria-labelledby'));
    expect(title?.textContent?.trim()).toBe('帳號');
    expect(el.getAttribute('aria-required')).toBe('true');
  });
});

@Component({
  standalone: true,
  imports: [InputComponent],
  template: `<app-input type="password" autocomplete="new-password" name="pw" inputId="pw-1" placeholder="請輸入密碼"
                        (passwordVisibilityChange)="visible.push($event)"></app-input>`,
})
class CredentialHostComponent {
  visible: boolean[] = [];
}

describe('InputComponent — 憑證欄位', () => {
  let fixture: ComponentFixture<CredentialHostComponent>;
  const root = () => fixture.nativeElement as HTMLElement;
  const field = () => root().querySelector('input.input-field') as HTMLInputElement;
  const eye = () => root().querySelector('button.input-eye') as HTMLButtonElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [CredentialHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(CredentialHostComponent);
    fixture.detectChanges();
    document.body.appendChild(root());
  });

  afterEach(() => root().remove());

  it('autocomplete、name、inputId 落在內層 input；畫面上 #pw-1 只有一個', () => {
    expect(field().getAttribute('autocomplete')).toBe('new-password');
    expect(field().getAttribute('name')).toBe('pw');
    expect(field().id).toBe('pw-1');
    expect(document.querySelectorAll('#pw-1').length).toBe(1);
  });

  it('inputId 只有空白 → 不輸出 id', () => {
    const solo = TestBed.createComponent(InputComponent);
    solo.componentRef.setInput('inputId', '  ');
    solo.detectChanges();
    expect((solo.nativeElement as HTMLElement).querySelector('input.input-field')!.hasAttribute('id')).toBeFalse();
  });

  it('眼睛按鈕：可用 Tab 移到、名稱「顯示密碼」、aria-pressed 跟著切換', () => {
    expect(eye().getAttribute('tabindex')).not.toBe('-1');
    expect(eye().getAttribute('aria-label')).toBe('顯示密碼');
    expect(eye().getAttribute('aria-pressed')).toBe('false');

    eye().click();
    fixture.detectChanges();
    expect(eye().getAttribute('aria-pressed')).toBe('true');
    expect(field().type).toBe('text');
  });

  it('點眼睛 → passwordVisibilityChange 依序發出 true、false', () => {
    eye().click();
    fixture.detectChanges();
    eye().click();
    fixture.detectChanges();
    expect(fixture.componentInstance.visible).toEqual([true, false]);
    expect(field().type).toBe('password');
  });
});

@Component({
  standalone: true,
  imports: [FieldComponent, InputComponent],
  template: `<app-field label="帳號"><app-input placeholder=""></app-input></app-field>`,
})
class EmptyHintFieldHostComponent {}

describe('InputComponent — 開發警告（沒有報讀名稱）', () => {
  let warn: jasmine.Spy;
  const inputWarnings = () => warn.calls.allArgs().filter(args => String(args[0]).startsWith('[app-input]'));

  beforeEach(async () => {
    warn = spyOn(console, 'warn');
    await TestBed.configureTestingModule({ imports: [InputComponent, EmptyHintFieldHostComponent] }).compileComponents();
  });

  function renderSolo(inputs: Record<string, string>): void {
    const f = TestBed.createComponent(InputComponent);
    for (const [k, v] of Object.entries(inputs)) f.componentRef.setInput(k, v);
    f.detectChanges();
    f.detectChanges();
  }

  it('提示文字空白、沒有其他名稱 → 警告一次', () => {
    renderSolo({ placeholder: '' });
    expect(inputWarnings().length).toBe(1);
  });

  it('提示文字是預設的「Placeholder」→ 警告', () => {
    renderSolo({});
    expect(inputWarnings().length).toBe(1);
  });

  it('提示文字有意義（「請輸入」）→ 不警告', () => {
    renderSolo({ placeholder: '請輸入' });
    expect(inputWarnings().length).toBe(0);
  });

  it('有 ariaLabel → 不警告', () => {
    renderSolo({ placeholder: '', ariaLabel: '登入帳號' });
    expect(inputWarnings().length).toBe(0);
  });

  it('有 inputId（外面有自己的 label for）→ 不警告', () => {
    renderSolo({ placeholder: '', inputId: 'acct' });
    expect(inputWarnings().length).toBe(0);
  });

  it('放在有標題的 app-field 裡（提示文字空白）→ 不警告', () => {
    const f = TestBed.createComponent(EmptyHintFieldHostComponent);
    f.detectChanges();
    expect(inputWarnings().length).toBe(0);
  });

  it('日期輸入框只有提示文字 → 警告（瀏覽器不拿日期欄的提示文字當名稱）', () => {
    renderSolo({ type: 'date', placeholder: '請選擇日期' });
    expect(inputWarnings().length).toBe(1);
  });
});

/**
 * 本體規格 input.ts 的「部位」「狀態」寫明的畫面與行為。
 */
describe('InputComponent — 規格寫明的部位與狀態', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [InputComponent] }).compileComponents();
  });

  afterEach(() => {
    document.body.querySelectorAll('.input-test-host, app-form-error-portal').forEach((el) => el.remove());
  });

  function render(inputs: Record<string, unknown> = {}) {
    const f = TestBed.createComponent(InputComponent);
    f.componentRef.setInput('ariaLabel', '名稱');
    for (const [key, value] of Object.entries(inputs)) f.componentRef.setInput(key, value);
    const wrap = document.createElement('div');
    wrap.className = 'input-test-host';
    wrap.style.cssText = 'position: fixed; left: 20px; top: 200px; width: 240px;';
    wrap.appendChild(f.nativeElement);
    document.body.appendChild(wrap);
    f.detectChanges();
    const host = f.nativeElement as HTMLElement;
    return {
      f,
      host,
      box: host.querySelector('.input-box') as HTMLElement,
      field: host.querySelector('input.input-field') as HTMLInputElement,
    };
  }
  type Rendered = ReturnType<typeof render>;

  function typeText(r: Rendered, text: string) {
    r.field.value = text;
    r.field.dispatchEvent(new Event('input'));
    r.f.detectChanges();
  }

  function focus(r: Rendered) {
    r.field.focus();
    r.field.dispatchEvent(new Event('focus'));
    r.f.detectChanges();
  }

  const css = (el: Element, pseudo?: string) => getComputedStyle(el, pseudo);
  const sum = (rgb: string) => rgb.match(/\d+/g)!.slice(0, 3).map(Number).reduce((a, b) => a + b, 0);
  const RED = 'rgb(201, 72, 72)';

  it('外框：白底、1px 灰框、圓角 8px；高度 L 40、M 36（預設）、S 32', () => {
    const { box } = render();
    expect(css(box).backgroundColor).toBe('rgb(255, 255, 255)');
    expect(css(box).borderTopWidth).toBe('1px');
    expect(css(box).borderTopLeftRadius).toBe('8px');
    expect(box.getBoundingClientRect().height).toBe(36);
    document.body.querySelectorAll('.input-test-host').forEach((el) => el.remove());
    expect(render({ size: 'L' }).box.getBoundingClientRect().height).toBe(40);
    expect(render({ size: 'S' }).box.getBoundingClientRect().height).toBe(32);
  });

  it('沒給 placeholder 顯示「Placeholder」，提示文字比輸入的字淡', () => {
    const { field } = render();
    expect(field.placeholder).toBe('Placeholder');
    expect(sum(css(field, '::placeholder').color)).toBeGreaterThan(sum(css(field).color));
  });

  it('眼睛按鈕只有密碼欄有', () => {
    expect(render().host.querySelector('.input-eye')).toBeNull();
    expect(render({ type: 'password' }).host.querySelector('.input-eye')).not.toBeNull();
  });

  it('清除鈕：有焦點又有值才出現；按下去清空，並擋掉 mousedown 的預設行為讓焦點留在輸入框', () => {
    const r = render();
    typeText(r, 'abc');
    expect(r.host.querySelector('.input-clear')).withContext('沒有焦點').toBeNull();
    focus(r);
    const clear = r.host.querySelector('.input-clear') as HTMLButtonElement;
    expect(clear).not.toBeNull();
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    clear.dispatchEvent(down);
    r.f.detectChanges();
    expect(down.defaultPrevented).withContext('mousedown 擋掉預設行為，焦點才不會離開輸入框').toBeTrue();
    expect(r.field.value).toBe('');
  });

  it('清除鈕：有焦點但沒有值時不出現', () => {
    const r = render();
    focus(r);
    expect(r.host.querySelector('.input-clear')).toBeNull();
  });

  it('清除鈕：密碼欄、唯讀欄不出現', () => {
    for (const inputs of [{ type: 'password' }, { readonly: true }]) {
      const r = render(inputs);
      typeText(r, 'abc');
      focus(r);
      expect(r.host.querySelector('.input-clear')).withContext(JSON.stringify(inputs)).toBeNull();
    }
  });

  it('錯誤訊息：紅底白字的浮層，預設在外框下方、errorPosition 設 top 在上方，不佔版面', async () => {
    const nextFrame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const below = render({ errorMessage: '格式不對' });
    await nextFrame();
    const tip = document.body.querySelector('app-form-error-portal') as HTMLElement;
    expect(tip).not.toBeNull();
    expect(tip.parentElement).toBe(document.body);
    expect(css(tip).position).toBe('fixed');
    const tipBox = tip.querySelector('.form-error-tooltip__box') as HTMLElement;
    expect(css(tipBox).backgroundColor).toBe(RED);
    expect(css(tipBox).color).toBe('rgb(255, 255, 255)');
    expect(tip.getBoundingClientRect().top).toBeGreaterThanOrEqual(below.box.getBoundingClientRect().bottom);
    below.f.destroy();

    const above = render({ errorMessage: '格式不對', errorPosition: 'top' });
    await nextFrame();
    const tipTop = document.body.querySelector('app-form-error-portal') as HTMLElement;
    expect(tipTop.getBoundingClientRect().bottom).toBeLessThanOrEqual(above.box.getBoundingClientRect().top);
  });

  it('滑過框線變深；有焦點、有錯誤、停用時不變', () => {
    const { box } = render();
    const rules = Array.from(document.styleSheets).flatMap((sheet) => {
      try { return Array.from(sheet.cssRules); } catch { return []; }
    }) as CSSStyleRule[];
    const hoverRules = rules.filter((r) => /\.input-box[^,\s]*:hover/.test(r.selectorText ?? ''));
    expect(hoverRules.length).withContext('找不到輸入框的滑過樣式').toBeGreaterThan(0);
    // 每一條改外框的滑過規則都要排除焦點、錯誤、停用
    for (const rule of hoverRules) {
      for (const state of ['input-wrap--focus', 'input-wrap--error', 'input-wrap--disabled']) {
        expect(rule.selectorText).withContext(state).toContain(`:not(.${state})`);
      }
    }
    // 滑過的框線顏色套到探針上，比預設的框線深
    const probe = document.createElement('div');
    probe.className = 'input-test-host';
    document.body.appendChild(probe);
    for (const rule of hoverRules) {
      expect(rule.style.borderColor).withContext(rule.selectorText).not.toBe('');
      probe.style.borderTop = `1px solid ${rule.style.borderColor}`;
      expect(sum(css(probe).borderTopColor)).withContext(rule.selectorText).toBeLessThan(sum(css(box).borderTopColor));
    }
  });

  it('有值、沒焦點：框線比預設深', () => {
    const emptyBorder = css(render().box).borderTopColor;
    const filledBorder = css(render({ initialValue: 'abc' }).box).borderTopColor;
    expect(sum(filledBorder)).toBeLessThan(sum(emptyBorder));
  });

  it('焦點：2px 藍色焦點框', () => {
    const r = render();
    focus(r);
    expect(css(r.box).outlineStyle).toBe('solid');
    expect(css(r.box).outlineWidth).toBe('2px');
    expect(css(r.box).outlineColor).toBe('rgb(58, 156, 205)');
  });

  it('錯誤：框線、文字、提示文字變紅；聚焦也沒有焦點框', () => {
    const r = render({ errorMessage: '格式不對' });
    focus(r);
    expect(css(r.box).borderTopColor).toBe(RED);
    expect(css(r.field).color).toBe(RED);
    expect(css(r.field, '::placeholder').color).toBe(RED);
    expect(css(r.box).outlineStyle).toBe('none');
  });

  it('停用：灰底、輸入的字變淡成提示文字的灰、禁止游標；有 errorMessage 也不顯示錯誤', () => {
    const normalColor = css(render().field).color;
    const r = render({ disabled: true, errorMessage: '格式不對' });
    expect(css(r.box).backgroundColor).not.toBe('rgb(255, 255, 255)');
    expect(sum(css(r.field).color)).toBeGreaterThan(sum(normalColor));
    expect(css(r.field).cursor).toBe('not-allowed');
    expect(css(r.field).color).withContext('輸入的字跟提示文字同色').toBe(css(r.field, '::placeholder').color);
    expect(css(r.box).borderTopColor).not.toBe(RED);
    expect(document.body.querySelector('app-form-error-portal')).toBeNull();
  });

  it('唯讀：跟停用一樣灰底，但字維持正常顏色；能選取、不能改', () => {
    const disabledBg = css(render({ disabled: true }).box).backgroundColor;
    const normalColor = css(render().field).color;
    const r = render({ readonly: true, initialValue: 'abc' });
    expect(css(r.box).backgroundColor).toBe(disabledBg);
    expect(css(r.field).color).toBe(normalColor);
    expect(r.field.readOnly).toBeTrue();
    expect(r.field.disabled).toBeFalse();
  });
});
