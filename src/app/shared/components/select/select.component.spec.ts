import { ApplicationRef, Component, NgZone } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { SelectComponent, SelectOption } from './select.component';
import { finishAnimations } from '../../testing/animations';
import { OPTION_COLORS, emulateStateCascade, systemColor } from '../../testing/state-cascade';
import { FieldComponent } from '../field/field.component';
import { ErrorTooltipDirective } from '../../directives/error-tooltip.directive';

describe('SelectComponent — options equality（防 CD loop 回歸）', () => {
  let fixture: ComponentFixture<SelectComponent>;
  let component: SelectComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SelectComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SelectComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('TC-EQ1: 相同內容不同引用的 options 不應觸發 _options signal 更新（防止 infinite CD loop）', () => {
    const a: SelectOption[] = [{ value: 'tw', label: '台灣' }, { value: 'jp', label: '日本' }];
    const b: SelectOption[] = [{ value: 'tw', label: '台灣' }, { value: 'jp', label: '日本' }];

    fixture.componentRef.setInput('options', a);
    fixture.detectChanges();
    const refAfterA = (component as any)._options();

    fixture.componentRef.setInput('options', b);
    fixture.detectChanges();
    const refAfterB = (component as any)._options();

    expect(refAfterB).toBe(refAfterA); // signal 未更新，引用相同
  });

  it('TC-EQ2: 內容不同的 options 仍應觸發 _options signal 更新', () => {
    const a: SelectOption[] = [{ value: 'tw', label: '台灣' }];
    const b: SelectOption[] = [{ value: 'jp', label: '日本' }];

    fixture.componentRef.setInput('options', a);
    fixture.detectChanges();
    const refAfterA = (component as any)._options();

    fixture.componentRef.setInput('options', b);
    fixture.detectChanges();
    const refAfterB = (component as any)._options();

    expect(refAfterB).not.toBe(refAfterA);
    expect(refAfterB[0].value).toBe('jp');
  });
});

describe('SelectComponent — dynamic options reactivity', () => {
  let fixture: ComponentFixture<SelectComponent>;
  let component: SelectComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SelectComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SelectComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('TC1: filteredOptions 應在 options input 動態更新後反映新值', () => {
    fixture.componentRef.setInput('options', [{ value: 'a', label: 'A' }]);
    fixture.detectChanges();

    fixture.componentRef.setInput('options', [{ value: 'b', label: 'B' }]);
    fixture.detectChanges();

    const filtered = component.filteredOptions();
    expect(filtered.length).toBe(1);
    expect(filtered[0].value).toBe('b');
  });

  it('TC2: displayLabel 應在 options 換為含相同 value 但不同 label 的新陣列後更新', () => {
    fixture.componentRef.setInput('options', [{ value: 'tn', label: '台南市' }]);
    component.writeValue('tn');
    fixture.detectChanges();
    expect(component.displayLabel()).toBe('台南市');

    fixture.componentRef.setInput('options', [
      { value: 'tn', label: '台南' },
      { value: 'tp', label: '台北' },
    ]);
    fixture.detectChanges();

    expect(component.displayLabel()).toBe('台南');
  });

  it('TC3: options 切換為空陣列後 filteredOptions 應為空', () => {
    fixture.componentRef.setInput('options', [{ value: 'a', label: 'A' }]);
    fixture.detectChanges();

    fixture.componentRef.setInput('options', []);
    fixture.detectChanges();

    expect(component.filteredOptions().length).toBe(0);
  });
});

// ── 下拉面板寬度必須等於 trigger（與 app-autocomplete 面板一致）──────────────────
// panel host 只綁 min-width、width 為 auto → position:fixed 的寬度是 shrink-to-fit
// ＝min(max-content, 可用寬)，而 max-content ＝最長選項不換行的寬度 → 選項一長面板就往外長、
// 手機上貼齊螢幕兩側，與同畫面其他下拉不一致（autocomplete 實測 trigger 366 / panel 506）。
describe('SelectComponent — 下拉面板寬度對齊 trigger', () => {
  let fixture: ComponentFixture<SelectComponent>;

  const LONG: SelectOption[] = [
    { value: 'a', label: '豆類加工食品（豆腐、豆乾、豆皮、豆腐乳、豆豉、豆漿除外）製造' },
    { value: 'b', label: '稻作栽培' },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SelectComponent] }).compileComponents();
    fixture = TestBed.createComponent(SelectComponent);
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-select-panel').forEach(el => el.remove());
  });

  it('長選項 → 面板不得超過 trigger 寬度', () => {
    const host = fixture.nativeElement as HTMLElement;
    host.style.display = 'block';
    host.style.width = '366px';
    document.body.appendChild(host);
    fixture.componentRef.setInput('options', LONG);
    fixture.detectChanges();

    (fixture.componentInstance as any).open();
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();   // 面板是動態元件，CD 走 ApplicationRef
    finishAnimations();                      // 進場縮放 0.9 → 1 播完再量，不然量到的是縮小的寬度

    const panel = document.querySelector('app-select-panel') as HTMLElement | null;
    expect(panel).withContext('面板應已開啟').toBeTruthy();
    const trigger = host.querySelector('.select-box') as HTMLElement;
    const tw = trigger.getBoundingClientRect().width;
    const pw = panel!.getBoundingClientRect().width;
    console.log(`[select panel-w] trigger=${tw.toFixed(1)} panel=${pw.toFixed(1)}`);
    expect(pw).withContext(`面板 ${pw.toFixed(1)}px 比 trigger ${tw.toFixed(1)}px 寬`).toBeLessThanOrEqual(tw);
  });
});

/**
 * 狀態標記（2026-11-09）：
 * - 選項帶 status 時，選項文字後面接紅色驚嘆號（aria-hidden），狀態文字用看不見的字接在名稱後面念。
 * - 選中項目有 status 時，選取框文字後面也有驚嘆號；選取框用 aria-describedby 指向狀態文字。
 * - 可輸入模式：關著時輸入框依文字寬度縮起來，驚嘆號緊接在文字後面；打開（在打字）時不顯示。
 * - status 只改 label 也要更新畫面（options 相等判斷要比 status）。
 */
describe('SelectComponent — 狀態標記', () => {
  const OPTS: SelectOption[] = [
    { value: 'a', label: '第一組', status: { label: '需處理' } },
    { value: 'b', label: '第二組' },
  ];
  let fixture: ComponentFixture<SelectComponent>;
  let component: SelectComponent;
  let el: HTMLElement;

  const setup = (searchable: boolean, value: string | null) => {
    fixture = TestBed.createComponent(SelectComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement;
    el.style.display = 'block';
    el.style.width = '360px';
    document.body.appendChild(el);
    fixture.componentRef.setInput('options', OPTS);
    fixture.componentRef.setInput('searchable', searchable);
    component.writeValue(value);
    fixture.detectChanges();
  };

  afterEach(() => {
    fixture.destroy();
    el.remove();
    document.querySelectorAll('app-select-panel, app-tooltip-portal').forEach(p => p.remove());
  });

  const openPanel = () => {
    (el.querySelector('.select-wrap') as HTMLElement).click();
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();   // 面板是動態元件，CD 走 ApplicationRef
    return Array.from(document.querySelectorAll<HTMLButtonElement>('app-select-panel .panel-option'));
  };

  const hoverText = (icon: HTMLElement) => {
    icon.dispatchEvent(new Event('mouseenter'));
    tick(300);
    TestBed.inject(ApplicationRef).tick();
    const text = document.querySelector('app-tooltip-portal .tooltip__text')?.textContent?.trim();
    icon.dispatchEvent(new Event('mouseleave'));
    flush();
    return text;
  };

  const LONG: SelectOption = { value: 'long', label: '這是一個非常非常長的分組名稱，用來看選取框放不下的時候', status: { label: '需處理' } };

  it('status 只改 label 也會更新 options；內容相同的新引用不會', () => {
    setup(false, null);
    const before = (component as any)._options();
    fixture.componentRef.setInput('options', OPTS.map(o => ({ ...o, status: o.status ? { ...o.status } : o.status })));
    fixture.detectChanges();
    expect((component as any)._options()).toBe(before);
    fixture.componentRef.setInput('options', [{ ...OPTS[0], status: { label: '資料不完整' } }, OPTS[1]]);
    fixture.detectChanges();
    expect((component as any)._options()).not.toBe(before);
  });

  it('不可輸入模式：選中有標記的項目，文字後面有紅色驚嘆號，aria-describedby 指向狀態文字', () => {
    setup(false, 'a');
    const trigger = el.querySelector('[role="combobox"]') as HTMLElement;
    const icon = trigger.querySelector('.select-status') as HTMLElement;
    expect(icon).not.toBeNull();
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(icon).color).toBe('rgb(201, 72, 72)');
    const text = trigger.querySelector('.select-field__text') as HTMLElement;
    expect(text.textContent!.trim()).toBe('第一組');
    expect(icon.getBoundingClientRect().left).toBeGreaterThanOrEqual(text.getBoundingClientRect().right);
    const id = trigger.getAttribute('aria-describedby')!;
    expect(el.querySelector('#' + id)!.textContent!.trim()).toBe('需處理');
  });

  it('選中沒有標記的項目：沒有驚嘆號，也沒有 aria-describedby', () => {
    setup(false, 'b');
    const trigger = el.querySelector('[role="combobox"]') as HTMLElement;
    expect(trigger.querySelector('.select-status')).toBeNull();
    expect(trigger.hasAttribute('aria-describedby')).toBeFalse();
    expect(trigger.textContent!.trim()).toBe('第二組');
  });

  it('可輸入模式關著：驚嘆號緊接在文字後面，不是推到最右邊', () => {
    setup(true, 'a');
    const input = el.querySelector('input.select-field') as HTMLInputElement;
    expect(input.value).toBe('第一組');
    expect(input.getAttribute('aria-describedby')).toBeTruthy();
    const icon = el.querySelector('.select-status') as HTMLElement;
    const arrow = el.querySelector('.select-arrow') as HTMLElement;
    const inputRect = input.getBoundingClientRect();
    const iconRect = icon.getBoundingClientRect();
    expect(iconRect.left - inputRect.right).toBeLessThanOrEqual(8);
    // 三個字約 42px；外框 360px，輸入框若沒縮起來會佔 300px 以上
    expect(inputRect.width).toBeLessThan(120);
    expect(arrow.getBoundingClientRect().left - iconRect.right).toBeGreaterThan(100);
  });

  it('可輸入模式打開（在打字）時不顯示驚嘆號，輸入框恢復佔滿', () => {
    setup(true, 'a');
    (el.querySelector('.select-wrap') as HTMLElement).click();
    fixture.detectChanges();
    expect(component.isOpen()).toBeTrue();
    expect(el.querySelector('.select-status')).toBeNull();
    const input = el.querySelector('input.select-field') as HTMLInputElement;
    expect(input.hasAttribute('aria-describedby')).toBeFalse();
    expect(input.getBoundingClientRect().width).toBeGreaterThan(200);
  });

  it('下拉選項：有標記的選項文字後面有驚嘆號，狀態文字接在名稱後面；滑到的選項驚嘆號跟著文字變淺色', () => {
    setup(false, null);
    (el.querySelector('.select-wrap') as HTMLElement).click();
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();   // 面板是動態元件，CD 走 ApplicationRef
    const options = Array.from(document.querySelectorAll<HTMLButtonElement>('app-select-panel .panel-option'));
    expect(options.length).toBe(2);
    const marked = options[0];
    const icon = marked.querySelector('.panel-status') as HTMLElement;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(icon).color).toBe('rgb(201, 72, 72)');
    expect(marked.querySelector('.panel-sr')!.textContent).toContain('需處理');
    expect(options[1].querySelector('.panel-status')).toBeNull();
    expect(options[1].textContent!.trim()).toBe('第二組');
    component.activeIndex.set(0);
    const panel = (component as any).panelRef;
    panel.setInput('activeIndex', 0);
    panel.changeDetectorRef.detectChanges();
    expect(marked.classList).toContain('panel-option--active');
    expect(getComputedStyle(icon).color).toBe(getComputedStyle(marked).color);
  });

  // 2026-11-09 定案：停用代表不能操作，標記跟停用的文字一樣變灰，不用紅色催人處理
  it('停用的選取框：選中有標記的項目時，驚嘆號跟停用的文字一樣是灰色', () => {
    setup(false, 'a');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    const trigger = el.querySelector('[role="combobox"]') as HTMLElement;
    const icon = trigger.querySelector('.select-status') as HTMLElement;
    const text = trigger.querySelector('.select-field__text') as HTMLElement;
    expect(getComputedStyle(icon).color).toBe(getComputedStyle(text).color);
    expect(getComputedStyle(icon).color).not.toBe('rgb(201, 72, 72)');
  });

  // 可輸入模式的驚嘆號在輸入框外面，不能靠繼承拿到停用的灰色；使用端頁面的字色是深色時最容易看出來
  it('停用的可輸入模式：選中有標記的項目時，驚嘆號跟停用的輸入框文字一樣是灰色', () => {
    setup(true, 'a');
    el.style.color = 'rgb(51, 51, 51)';
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    const input = el.querySelector('input.select-field') as HTMLInputElement;
    const icon = el.querySelector('.select-status') as HTMLElement;
    expect(input.disabled).toBeTrue();
    expect(icon).not.toBeNull();
    expect(getComputedStyle(icon).color).toBe(getComputedStyle(input).color);
    expect(getComputedStyle(icon).color).not.toBe('rgb(201, 72, 72)');
  });

  it('停用的下拉選項：驚嘆號跟停用的文字一樣是灰色', () => {
    setup(false, null);
    fixture.componentRef.setInput('options', [...OPTS, { value: 'c', label: '第三組', disabled: true, status: { label: '需處理' } }]);
    fixture.detectChanges();
    (el.querySelector('.select-wrap') as HTMLElement).click();
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    const options = Array.from(document.querySelectorAll<HTMLButtonElement>('app-select-panel .panel-option'));
    const disabled = options[2];
    const icon = disabled.querySelector('.panel-status') as HTMLElement;
    expect(getComputedStyle(icon).color).toBe(getComputedStyle(disabled).color);
    expect(getComputedStyle(icon).color).not.toBe('rgb(201, 72, 72)');
  });

  it('選取框的驚嘆號：滑過顯示狀態文字', fakeAsync(() => {
    setup(false, 'a');
    expect(hoverText(el.querySelector('.select-status') as HTMLElement)).toBe('需處理');
  }));

  it('下拉選項的驚嘆號：滑過顯示狀態文字', fakeAsync(() => {
    setup(false, null);
    const options = openPanel();
    expect(hoverText(options[0].querySelector('.panel-status') as HTMLElement)).toBe('需處理');
  }));

  it('不可輸入模式：從沒選到點選有標記的項目，關上後選取框文字後面出現驚嘆號', () => {
    setup(false, null);
    expect(el.querySelector('.select-status')).toBeNull();
    openPanel()[0].click();
    fixture.detectChanges();
    expect(component.isOpen()).toBeFalse();
    const trigger = el.querySelector('[role="combobox"]') as HTMLElement;
    expect(trigger.querySelector('.select-status')).not.toBeNull();
    expect(trigger.getAttribute('aria-describedby')).toBeTruthy();
  });

  it('可輸入模式：從沒選到點選有標記的項目，關上後輸入框文字後面出現驚嘆號', () => {
    setup(true, null);
    expect(el.querySelector('.select-status')).toBeNull();
    openPanel()[0].click();
    fixture.detectChanges();
    expect(component.isOpen()).toBeFalse();
    const input = el.querySelector('input.select-field') as HTMLInputElement;
    expect(input.value).toBe('第一組');
    expect(el.querySelector('.select-status')).not.toBeNull();
    expect(input.getAttribute('aria-describedby')).toBeTruthy();
  });

  it('可輸入模式：打開後按 Esc 關上，驚嘆號回來，輸入框再縮回文字寬度', () => {
    setup(true, 'a');
    openPanel();
    expect(el.querySelector('.select-status')).toBeNull();
    const input = el.querySelector('input.select-field') as HTMLInputElement;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(component.isOpen()).toBeFalse();
    expect(el.querySelector('.select-status')).not.toBeNull();
    expect(input.getBoundingClientRect().width).toBeLessThan(120);
  });

  it('不可輸入模式、名稱很長：文字用刪節號收起來，驚嘆號還在框內、在箭頭左邊', () => {
    setup(false, null);
    fixture.componentRef.setInput('options', [LONG]);
    component.writeValue('long');
    fixture.detectChanges();
    const text = el.querySelector('.select-field__text') as HTMLElement;
    const icon = (el.querySelector('.select-status') as HTMLElement).getBoundingClientRect();
    const arrow = (el.querySelector('.select-arrow') as HTMLElement).getBoundingClientRect();
    expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
    expect(getComputedStyle(text).textOverflow).toBe('ellipsis');
    expect(icon.width).toBeGreaterThan(0);
    expect(icon.right).toBeLessThanOrEqual(arrow.left);
  });

  it('可輸入模式、名稱很長：驚嘆號還在框內、在箭頭左邊', () => {
    setup(true, null);
    fixture.componentRef.setInput('options', [LONG]);
    component.writeValue('long');
    fixture.detectChanges();
    const icon = (el.querySelector('.select-status') as HTMLElement).getBoundingClientRect();
    const arrow = (el.querySelector('.select-arrow') as HTMLElement).getBoundingClientRect();
    expect(icon.width).toBeGreaterThan(0);
    expect(icon.right).toBeLessThanOrEqual(arrow.left);
  });

  it('手機寬度：可輸入模式量寬度用的隱藏文字跟輸入框一樣是 16px，文字不會被切掉', async () => {
    // 核心樣式在 767px 以下把輸入框強制成 16px（防 iOS 放大）；量寬度的隱藏文字也要跟著變，欄寬才夠
    // 測試頁本身的寬度不固定，所以桌機、手機各開一個固定寬度的 iframe，把目前頁面的樣式規則抄進去再量
    setup(true, 'a');
    const label = '第一組資料需要補齊';
    const css = Array.from(document.styleSheets).map(sheet => {
      try { return Array.from(sheet.cssRules).map(r => r.cssText).join('\n'); } catch { return ''; }
    }).join('\n');
    const renderAt = (width: number) => {
      const frame = document.createElement('iframe');
      frame.style.width = `${width}px`;
      frame.style.height = '120px';
      document.body.appendChild(frame);
      const doc = frame.contentDocument!;
      const style = doc.createElement('style');
      style.textContent = css;
      doc.head.appendChild(style);
      const copy = doc.importNode(el, true) as HTMLElement;
      copy.style.fontSize = '14px';   // 使用端內文字級
      doc.body.appendChild(copy);
      const fit = copy.querySelector('.select-input-fit--on') as HTMLElement;
      const input = copy.querySelector('input.select-field') as HTMLInputElement;
      fit.setAttribute('data-value', label);
      input.value = label;
      const win = frame.contentWindow!;
      const result = {
        inputFont: win.getComputedStyle(input).fontSize,
        shadowFont: win.getComputedStyle(fit, '::after').fontSize,
        cut: input.scrollWidth - input.clientWidth,
      };
      frame.remove();
      return result;
    };
    const desk = renderAt(1024);
    const phone = renderAt(375);
    expect(desk.inputFont).toBe('14px');
    expect(phone.inputFont).toBe('16px');
    expect(phone.shadowFont).toBe('16px');
    // 手機寬度切掉的不能比桌機多
    expect(phone.cut).toBeLessThanOrEqual(desk.cut);
  });
});

/** 放在欄位裡、標題是「類別」：驗它不會連到欄位標題 */
@Component({
  standalone: true,
  imports: [FieldComponent, SelectComponent],
  template: `<app-field label="類別"><app-select [options]="options"></app-select></app-field>`,
})
class SelectInFieldHostComponent {
  options: SelectOption[] = [{ value: 'a', label: '甲' }];
}

/**
 * 本體規格 select.ts 的「部位」「狀態」「無障礙」「可以這樣做」「不要這樣做」寫明的畫面與行為。
 * 狀態標記與面板寬度由上面的區塊鎖住。
 */
describe('SelectComponent — 規格寫明的部位、狀態與報讀', () => {
  const OPTS: SelectOption[] = [
    { value: 'a', label: 'Apple' },
    { value: 'b', label: 'Banana' },
    { value: 'c', label: 'Cherry', disabled: true },
    { value: 'd', label: 'Durian' },
  ];
  const MANY: SelectOption[] = Array.from({ length: 10 }, (_, i) => ({ value: i, label: `選項 ${i + 1}` }));
  const LONG: SelectOption = { value: 'long', label: '這是一個非常非常非常非常長的選項名稱，用來看放不下的時候' };
  const RED = 'rgb(201, 72, 72)';

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SelectComponent, SelectInFieldHostComponent] }).compileComponents();
  });

  afterEach(() => {
    document.querySelectorAll('.sel-test-host, app-select-panel, app-form-error-portal').forEach((el) => el.remove());
  });

  function render(inputs: Record<string, unknown> = {}, value: unknown = null, top = 200) {
    const f = TestBed.createComponent(SelectComponent);
    f.componentRef.setInput('options', OPTS);
    for (const [key, v] of Object.entries(inputs)) f.componentRef.setInput(key, v);
    f.componentInstance.writeValue(value);
    const wrap = document.createElement('div');
    wrap.className = 'sel-test-host';
    wrap.style.cssText = `position: fixed; left: 20px; top: ${top}px; width: 240px;`;
    wrap.appendChild(f.nativeElement);
    document.body.appendChild(wrap);
    f.detectChanges();
    const host = f.nativeElement as HTMLElement;
    const trigger = () => (host.querySelector('.select-field--readonly') ?? host.querySelector('input.select-field')) as HTMLElement;
    return {
      f,
      host,
      box: host.querySelector('.select-box') as HTMLElement,
      trigger,
      wrapEl: host.querySelector('.select-wrap') as HTMLElement,
    };
  }
  type Rendered = ReturnType<typeof render>;

  const appTick = () => TestBed.inject(ApplicationRef).tick();
  const panel = () => document.querySelector('app-select-panel') as HTMLElement | null;
  const options = () => Array.from(document.querySelectorAll<HTMLButtonElement>('app-select-panel .panel-option'));
  const activeLabel = () => document.querySelector('app-select-panel .panel-option--active')?.textContent?.trim();
  const css = (el: Element, pseudo?: string) => getComputedStyle(el, pseudo);
  const sum = (c: string) => {
    const m = c.match(/\d+/g);
    if (!m) throw new Error(`color "${c}"`);
    return m.slice(0, 3).map(Number).reduce((a, b) => a + b, 0);
  };
  const nextFrame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

  function click(r: Rendered) {
    r.wrapEl.click();
    r.f.detectChanges();
    appTick();
  }
  function key(r: Rendered, k: string) {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
    r.trigger().dispatchEvent(e);
    r.f.detectChanges();
    appTick();
    return e;
  }

  it('外框：高度 L 40、M 36（預設）、S 32，圓角 8px', () => {
    const { box } = render();
    expect(box.getBoundingClientRect().height).toBe(36);
    expect(css(box).borderTopLeftRadius).toBe('8px');
    expect(render({ size: 'L' }).box.getBoundingClientRect().height).toBe(40);
    expect(render({ size: 'S' }).box.getBoundingClientRect().height).toBe(32);
  });

  it('選取框文字：沒選顯示「請選擇」灰色；選了顯示名稱；不可輸入模式名稱太長用刪節號', () => {
    // TestBed 建下一個元件時會移除上一個，所以量到的值要先存起來
    const empty = render();
    expect(empty.trigger().textContent!.trim()).toBe('請選擇');
    const placeholderColor = css(empty.trigger()).color;
    const picked = render({}, 'b');
    expect(picked.trigger().textContent!.trim()).toBe('Banana');
    expect(sum(placeholderColor)).toBeGreaterThan(sum(css(picked.trigger()).color));

    const long = render({ options: [LONG] }, 'long');
    expect(css(long.trigger()).textOverflow).toBe('ellipsis');
    expect(long.trigger().scrollWidth).toBeGreaterThan(long.trigger().clientWidth);
  });

  it('清除鈕：clearable、有值、沒停用才出現，按了清回沒選；不在 Tab 順序裡、標「清除」', () => {
    expect(render({}, 'a').host.querySelector('.select-clear')).withContext('沒設 clearable').toBeNull();
    expect(render({ clearable: true }).host.querySelector('.select-clear')).withContext('沒有值').toBeNull();
    expect(render({ clearable: true, disabled: true }, 'a').host.querySelector('.select-clear')).withContext('停用').toBeNull();
    const r = render({ clearable: true }, 'a');
    const clear = r.host.querySelector('.select-clear') as HTMLButtonElement;
    expect(clear.getAttribute('aria-label')).toBe('清除');
    expect(clear.tabIndex).toBe(-1);
    clear.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    r.f.detectChanges();
    expect(r.f.componentInstance.value()).toBeNull();
    expect(r.trigger().textContent!.trim()).toBe('請選擇');
  });

  it('箭頭：清單打開時轉成向上', () => {
    const r = render();
    const arrow = r.host.querySelector('.select-arrow') as HTMLElement;
    expect(css(arrow).transform).toBe('none');
    click(r);
    finishAnimations();
    expect(css(arrow).transform).toBe('matrix(-1, 0, 0, -1, 0, 0)');
  });

  it('下拉清單：在選取框下方 4px、跟選取框一樣寬，掛在 body；選項高 32', () => {
    const r = render();
    click(r);
    finishAnimations();
    expect(panel()!.parentElement).toBe(document.body);
    const p = panel()!.getBoundingClientRect();
    const b = r.box.getBoundingClientRect();
    expect(Math.round(p.top - b.bottom)).toBe(4);
    expect(Math.abs(p.width - b.width)).toBeLessThanOrEqual(1);
    expect(options()[0].getBoundingClientRect().height).toBe(32);
  });

  it('下拉清單：下方空間不夠時改到上方', () => {
    const r = render({}, null, window.innerHeight - 60);
    click(r);
    finishAnimations();
    const p = panel()!.getBoundingClientRect();
    expect(Math.round(r.box.getBoundingClientRect().top - p.bottom)).toBe(4);
  });

  it('下拉清單：清單最高 192px，大約露出 5 個半，再多就捲動', () => {
    const r = render({ options: MANY });
    click(r);
    finishAnimations();
    const scroll = panel()!.querySelector('.panel-scroll') as HTMLElement;
    expect(scroll.clientHeight).toBe(192);
    expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight);
  });

  it('下拉清單：移到的選項中藍底白字；停用的選項變淡、點了不會選', () => {
    const r = render();
    key(r, 'ArrowDown');
    finishAnimations();
    const [first, , cherry] = options();
    options().forEach((o) => (o.style.transition = 'none'));
    expect(css(first).backgroundColor).toBe(OPTION_COLORS.hover);
    expect(css(first).color).toBe(OPTION_COLORS.textOnFill);
    expect(css(cherry).opacity).toBe('0.45');
    cherry.click();
    r.f.detectChanges();
    expect(r.f.componentInstance.value()).toBeNull();
    expect(panel()).not.toBeNull();
  });

  describe('目前的值、按下、強制色彩（提案 C）', () => {
    let restore: (() => void) | null = null;
    afterEach(() => { restore?.(); restore = null; });
    const noTransition = () => options().forEach((o) => (o.style.transition = 'none'));

    it('沒有值：沒有選項標成目前的值', () => {
      const r = render();
      click(r);
      expect(document.querySelectorAll('app-select-panel .panel-option--selected').length).toBe(0);
    });

    it('打開時目前的值是最深藍白字、跟移到的選項重疊時加 2px 內框；按 ↓ 移走後仍是最深藍、內框拿掉，移到的選項是中藍', () => {
      const r = render({}, 'b');
      click(r);
      finishAnimations();
      noTransition();
      const banana = options()[1];
      expect(banana.classList).toContain('panel-option--selected');
      expect(css(banana).backgroundColor).toBe(OPTION_COLORS.selected);
      expect(css(banana).color).toBe(OPTION_COLORS.textOnFill);
      expect(activeLabel()).toBe('Banana');
      expect(css(banana).outlineStyle).toBe('solid');
      expect(css(banana).outlineWidth).toBe('2px');
      expect(css(banana).outlineOffset).toBe('-2px');
      expect(css(banana).outlineColor).toBe(OPTION_COLORS.ring);
      key(r, 'ArrowDown');
      noTransition();
      expect(activeLabel()).toBe('Durian');
      expect(css(banana).backgroundColor).toBe(OPTION_COLORS.selected);
      expect(css(banana).outlineStyle).toBe('none');
      expect(css(options()[3]).backgroundColor).toBe(OPTION_COLORS.hover);
      expect(css(options()[3]).color).toBe(OPTION_COLORS.textOnFill);
    });

    it('目前的值是停用的選項：照停用的樣子（變淡），不標成目前的值的深藍', () => {
      const r = render({}, 'c');
      click(r);
      noTransition();
      const cherry = options()[2];
      expect(css(cherry).opacity).toBe('0.45');
      expect(css(cherry).backgroundColor).not.toBe(OPTION_COLORS.selected);
    });

    it('滑過：中藍白字；按下（含滑過又按下）：比滑過深一階 calmblue/80；目前的值滑過、按下：底色不變、加內框', () => {
      const r = render({}, 'b');
      click(r);
      key(r, 'ArrowDown'); // 移到的選項換到 Durian，Apple、Banana 都不是移到的選項
      restore = emulateStateCascade('.panel-option');
      const [apple, banana] = options();
      apple.classList.add('st-hover');
      expect(css(apple).backgroundColor).toBe(OPTION_COLORS.hover);
      expect(css(apple).color).toBe(OPTION_COLORS.textOnFill);
      apple.classList.add('st-active');
      expect(css(apple).backgroundColor).toBe(OPTION_COLORS.pressed);
      expect(css(apple).color).toBe(OPTION_COLORS.textOnFill);
      apple.classList.remove('st-hover');
      expect(css(apple).backgroundColor).toBe(OPTION_COLORS.pressed);
      for (const st of [['st-hover'], ['st-active'], ['st-hover', 'st-active']]) {
        banana.classList.remove('st-hover', 'st-active');
        banana.classList.add(...st);
        expect(css(banana).backgroundColor).withContext(st.join('+')).toBe(OPTION_COLORS.selected);
        expect(css(banana).outlineColor).withContext(st.join('+')).toBe(OPTION_COLORS.ring);
        expect(css(banana).outlineOffset).withContext(st.join('+')).toBe('-2px');
      }
    });

    it('有狀態標記的選項：平常驚嘆號是紅色；是目前的值、移到、滑過時跟著字變白', () => {
      const r = render({ options: [{ value: 'a', label: 'Apple', status: { label: '需處理' } }, { value: 'b', label: 'Banana', status: { label: '需處理' } }] }, 'a');
      click(r);
      key(r, 'ArrowDown');
      noTransition();
      restore = emulateStateCascade('.panel-option');
      const [apple, banana] = options();
      expect(activeLabel()).toContain('Banana');
      const icon = (o: Element) => o.querySelector('.panel-status') as HTMLElement;
      expect(css(icon(apple)).color).withContext('目前的值').toBe(OPTION_COLORS.textOnFill);
      expect(css(icon(banana)).color).withContext('移到').toBe(OPTION_COLORS.textOnFill);
      key(r, 'ArrowUp');
      expect(css(icon(banana)).color).withContext('平常').toBe(RED);
      banana.classList.add('st-hover');
      expect(css(icon(banana)).color).withContext('滑過').toBe(OPTION_COLORS.textOnFill);
    });

    it('強制色彩：移到、滑過、按下畫 2px 系統醒目色內框；目前的值用系統選取色實心底，跟移到、滑過、按下重疊時內框換選取字色', () => {
      const r = render({}, 'b');
      click(r);
      key(r, 'ArrowDown');
      restore = emulateStateCascade('.panel-option', { forcedColors: true });
      const [apple, banana, , durian] = options();
      const highlight = systemColor('Highlight');
      expect(css(durian).outlineColor).withContext('移到').toBe(highlight);
      expect(css(durian).outlineOffset).withContext('移到').toBe('-2px');
      for (const st of ['st-hover', 'st-active']) {
        apple.classList.remove('st-hover', 'st-active');
        apple.classList.add(st);
        expect(css(apple).outlineStyle).withContext(st).toBe('solid');
        expect(css(apple).outlineColor).withContext(st).toBe(highlight);
      }
      expect(css(banana).backgroundColor).toBe(highlight);
      expect(css(banana).color).toBe(systemColor('HighlightText'));
      // 內框畫在選取色底上，要跟底配對：CanvasText 在 Windows 11 的對比主題對 Highlight 只有約 1.44–1.91:1
      // 這個瀏覽器不在強制色彩模式時，HighlightText 跟 CanvasText 都算成黑色，量算出來的顏色分不出兩者，
      // 所以另查樣式表：強制色彩下給「目前的值」內框上色的規則，每一條都要是 HighlightText
      const ringRules: CSSStyleRule[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try { rules = sheet.cssRules; } catch { continue; }
        for (const r of Array.from(rules)) {
          if (!(r instanceof CSSMediaRule) || !r.conditionText.includes('forced-colors: active')) continue;
          for (const inner of Array.from(r.cssRules)) {
            if (inner instanceof CSSStyleRule && inner.selectorText.includes('panel-option--selected')
              && inner.style.getPropertyValue('outline-color')) ringRules.push(inner);
          }
        }
      }
      expect(ringRules.length).withContext('強制色彩下目前的值的內框規則').toBeGreaterThan(0);
      for (const r of ringRules) {
        expect(r.style.getPropertyValue('outline-color').toLowerCase()).withContext(r.selectorText).toBe('highlighttext');
      }
      const highlightText = systemColor('HighlightText');
      for (const st of ['st-hover', 'st-active']) {
        banana.classList.remove('st-hover', 'st-active');
        banana.classList.add(st);
        expect(css(banana).backgroundColor).withContext(st).toBe(highlight);
        expect(css(banana).outlineStyle).withContext(st).toBe('solid');
        expect(css(banana).outlineColor).withContext(st).toBe(highlightText);
        expect(css(banana).outlineOffset).withContext(st).toBe('-2px');
      }
      banana.classList.remove('st-hover', 'st-active');
    });

    it('減少動態：選項的底色、字色直接換，不做過渡', () => {
      const r = render();
      click(r);
      let found = false;
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try { rules = sheet.cssRules; } catch { continue; }
        for (const rule of Array.from(rules)) {
          if (!(rule instanceof CSSMediaRule) || !/prefers-reduced-motion:\s*reduce/.test(rule.conditionText)) continue;
          for (const inner of Array.from(rule.cssRules)) {
            if (inner instanceof CSSStyleRule && inner.selectorText.includes('.panel-option') && inner.style.transition.includes('none')) found = true;
          }
        }
      }
      expect(found).withContext('找不到下拉選項的減少動態規則').toBeTrue();
    });
  });

  it('下拉清單：可輸入模式篩不到東西時顯示「無符合結果」', () => {
    const r = render({ searchable: true });
    const input = r.trigger() as HTMLInputElement;
    input.value = 'zzz';
    input.dispatchEvent(new Event('input'));
    r.f.detectChanges();
    appTick();
    expect(options().length).toBe(0);
    expect(panel()!.querySelector('.panel-empty')!.textContent!.trim()).toBe('無符合結果');
  });

  it('下拉清單：不可輸入模式根本沒有選項時，也顯示「無符合結果」', () => {
    const r = render({ options: [] });
    click(r);
    expect(panel()).not.toBeNull();
    expect(options().length).toBe(0);
    expect(panel()!.querySelector('.panel-empty')!.textContent!.trim()).toBe('無符合結果');
  });

  it('錯誤訊息：預設在選取框下方，errorPosition 設 top 在上方', async () => {
    const below = render({ errorMessage: '必填' });
    await nextFrame();
    const tip = document.body.querySelector('app-form-error-portal') as HTMLElement;
    expect(tip).not.toBeNull();
    expect(tip.getBoundingClientRect().top).toBeGreaterThanOrEqual(below.box.getBoundingClientRect().bottom);
    below.f.destroy();

    const above = render({ errorMessage: '必填', errorPosition: 'top' });
    await nextFrame();
    const tipTop = document.body.querySelector('app-form-error-portal') as HTMLElement;
    expect(tipTop.getBoundingClientRect().bottom).toBeLessThanOrEqual(above.box.getBoundingClientRect().top);
  });

  it('預設：白底淺灰框；有值時框線比預設深', () => {
    const empty = render().box;
    expect(css(empty).backgroundColor).toBe('rgb(255, 255, 255)');
    const emptyBorder = css(empty).borderTopColor;
    const filled = render({}, 'a').box;
    expect(sum(css(filled).borderTopColor)).toBeLessThan(sum(emptyBorder));
  });

  it('滑過：框線變深；清單打開、錯誤、停用時不變', () => {
    const { box } = render();
    const rules = Array.from(document.styleSheets).flatMap((sheet) => {
      try { return Array.from(sheet.cssRules); } catch { return []; }
    }) as CSSStyleRule[];
    const hoverRules = rules.filter((r) => /\.select-box[^,\s]*:hover/.test(r.selectorText ?? ''));
    expect(hoverRules.length).withContext('找不到選取框的滑過樣式').toBeGreaterThan(0);
    const probe = document.createElement('div');
    probe.className = 'sel-test-host';
    document.body.appendChild(probe);
    for (const rule of hoverRules) {
      for (const state of ['select-wrap--open', 'select-wrap--error', 'select-wrap--disabled']) {
        expect(rule.selectorText).withContext(state).toContain(`:not(.${state})`);
      }
      expect(rule.style.borderColor).withContext(rule.selectorText).not.toBe('');
      probe.style.borderTop = `1px solid ${rule.style.borderColor}`;
      expect(sum(css(probe).borderTopColor)).withContext(rule.selectorText).toBeLessThan(sum(css(box).borderTopColor));
    }
  });

  it('焦點：Tab 移到選取框上有 2px 藍色焦點框，清單不會自己打開', () => {
    const r = render();
    expect(css(r.box).outlineStyle).toBe('none');
    r.trigger().focus();
    // CI 視窗沒焦點時瀏覽器不發 focus 事件，手動補發
    r.trigger().dispatchEvent(new FocusEvent('focus'));
    r.f.detectChanges();
    expect(css(r.box).outlineStyle).toBe('solid');
    expect(css(r.box).outlineWidth).toBe('2px');
    expect(css(r.box).outlineColor).toBe('rgb(58, 156, 205)');
    expect(panel()).toBeNull();
  });

  it('打開：有藍色焦點框；點選取框以外的地方會關上', () => {
    const r = render();
    click(r);
    expect(panel()).not.toBeNull();
    expect(css(r.box).outlineWidth).toBe('2px');
    expect(css(r.box).outlineColor).toBe('rgb(58, 156, 205)');
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    r.f.detectChanges();
    appTick();
    expect(panel()).toBeNull();
  });

  it('錯誤：紅框，文字和 placeholder 變紅', () => {
    const empty = render({ errorMessage: '必填' });
    expect(css(empty.box).borderTopColor).toBe(RED);
    expect(css(empty.trigger()).color).toBe(RED);
    const picked = render({ errorMessage: '必填' }, 'a');
    expect(css(picked.trigger()).color).toBe(RED);
    const searchable = render({ errorMessage: '必填', searchable: true });
    expect(css(searchable.trigger(), '::placeholder').color).toBe(RED);
  });

  it('停用：灰底，文字跟 placeholder 同一個灰色，點了不會打開；有 errorMessage 也不顯示錯誤', async () => {
    const plain = render();
    const placeholderColor = css(plain.trigger()).color;
    const plainBg = css(plain.box).backgroundColor;
    expect(plainBg).toBe('rgb(255, 255, 255)');
    const r = render({ disabled: true, errorMessage: '必填' }, 'a');
    await nextFrame();
    const probe = document.createElement('div');
    probe.className = 'sel-test-host';
    probe.style.background = 'var(--input\\/disabled, #f7f7f7)';
    document.body.appendChild(probe);
    const grey = css(probe).backgroundColor;
    expect(grey).not.toBe('rgba(0, 0, 0, 0)');
    expect(grey).not.toBe(plainBg);
    expect(css(r.box).backgroundColor).toBe(grey);
    expect(css(r.trigger()).color).toBe(placeholderColor);
    expect(css(r.box).borderTopColor).not.toBe(RED);
    expect(document.body.querySelector('app-form-error-portal')).toBeNull();
    click(r);
    expect(panel()).toBeNull();
  });

  it('鍵盤（關著）：↓、Enter、空白鍵打開並移到選的項目，沒選移到第一個；↑ 沒選時移到最後一個', () => {
    for (const k of ['ArrowDown', 'Enter', ' ']) {
      const r = render();
      expect(key(r, k).defaultPrevented).withContext(k).toBeTrue();
      expect(panel()).withContext(k).not.toBeNull();
      expect(activeLabel()).withContext(k).toBe('Apple');
      r.f.destroy();
      const picked = render({}, 'b');
      key(picked, k);
      expect(activeLabel()).withContext(`${k} 已選`).toBe('Banana');
      picked.f.destroy();
    }
    const up = render();
    key(up, 'ArrowUp');
    expect(activeLabel()).toBe('Durian');
  });

  it('鍵盤（開著）：↑↓ 移動、到頭繞回、跳過停用；Enter、空白鍵選定並關上', () => {
    const r = render();
    key(r, 'ArrowDown');
    key(r, 'ArrowDown');
    expect(activeLabel()).toBe('Banana');
    key(r, 'ArrowDown');
    expect(activeLabel()).withContext('跳過停用的 Cherry').toBe('Durian');
    key(r, 'ArrowDown');
    expect(activeLabel()).withContext('繞回第一個').toBe('Apple');
    key(r, 'ArrowUp');
    expect(activeLabel()).withContext('往上繞回最後一個').toBe('Durian');
    key(r, 'Enter');
    expect(r.f.componentInstance.value()).toBe('d');
    expect(panel()).toBeNull();

    const s = render();
    key(s, 'ArrowDown');
    key(s, 'ArrowDown');
    key(s, ' ');
    expect(s.f.componentInstance.value()).toBe('b');
    expect(panel()).toBeNull();
  });

  it('鍵盤：按住 Enter、空白鍵只打開清單，連發不會接著選到第一項；放開再按才選定', () => {
    for (const searchable of [false, true]) {
      for (const k of searchable ? ['Enter'] : ['Enter', ' ']) {
        const ctx = `${searchable ? '可輸入' : '不可輸入'} ${k}`;
        const r = render({ searchable });
        key(r, k);
        for (let i = 0; i < 3; i++) {
          const held = new KeyboardEvent('keydown', { key: k, repeat: true, bubbles: true, cancelable: true });
          r.trigger().dispatchEvent(held);
          r.f.detectChanges();
          appTick();
          expect(held.defaultPrevented).withContext(ctx).toBeTrue();
        }
        expect(panel()).withContext(ctx).not.toBeNull();
        expect(r.f.componentInstance.value()).withContext(ctx).toBeNull();
        key(r, k);
        expect(r.f.componentInstance.value()).withContext(ctx).toBe('a');
        r.f.destroy();
      }
    }
  });

  it('鍵盤：清單開著按 Tab 會選定目前移到的選項', () => {
    const r = render();
    key(r, 'ArrowDown');
    key(r, 'ArrowDown');
    key(r, 'Tab');
    expect(r.f.componentInstance.value()).toBe('b');
    expect(panel()).toBeNull();
  });

  it('鍵盤：Esc 關上清單、不改選值，焦點離開選取框', () => {
    const r = render({}, 'a');
    r.trigger().focus();
    key(r, 'ArrowDown');
    key(r, 'ArrowDown');
    expect(panel()).not.toBeNull();
    key(r, 'Escape');
    expect(panel()).toBeNull();
    expect(r.f.componentInstance.value()).toBe('a');
    expect(document.activeElement).not.toBe(r.trigger());
  });

  it('鍵盤（可輸入模式）：打字後移到的選項清掉；直接按 Enter 什麼都不選、關上清單、打的字清掉；先按 ↓ 再 Enter 才選定', () => {
    {
      const k = 'Enter';
      const r = render({ searchable: true }, 'a');
      const input = r.trigger() as HTMLInputElement;
      const type = (text: string) => {
        input.value = text;
        input.dispatchEvent(new Event('input'));
        r.f.detectChanges();
        appTick();
      };
      type('an');
      expect(panel()).withContext(k).not.toBeNull();
      expect(activeLabel()).withContext(`${k}：打字後沒有移到的選項`).toBeUndefined();
      key(r, 'ArrowDown');
      expect(activeLabel()).withContext(k).toBe('Banana');
      type('ana');
      expect(activeLabel()).withContext(`${k}：移到選項後再打一個字，移到的選項清掉`).toBeUndefined();
      expect(key(r, k).defaultPrevented).withContext(`${k}：打不出來`).toBeTrue();
      expect(r.f.componentInstance.value()).withContext(k).toBe('a');
      expect(panel()).withContext(k).toBeNull();
      expect(input.value).withContext(`${k}：打的字清掉，退回原本的值`).toBe('Apple');

      type('an');
      key(r, 'ArrowDown');
      expect(activeLabel()).withContext(k).toBe('Banana');
      key(r, 'Enter');
      expect(r.f.componentInstance.value()).withContext(k).toBe('b');
      r.f.destroy();
    }
  });

  it('鍵盤（可輸入模式、關著）：空白鍵打開清單、不打進輸入框；按住不放的連發也不打進去，放開後再按才是打字', () => {
    const r = render({ searchable: true }, 'b');
    expect(panel()).toBeNull();
    expect(key(r, ' ').defaultPrevented).toBeTrue();
    expect(panel()).not.toBeNull();
    expect(activeLabel()).toBe('Banana');
    const held = new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true, cancelable: true });
    r.trigger().dispatchEvent(held);
    expect(held.defaultPrevented).withContext('連發').toBeTrue();
    expect(panel()).not.toBeNull();
    expect(key(r, ' ').defaultPrevented).withContext('再按一次').toBeFalse();
    const typing = new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true, cancelable: true });
    r.trigger().dispatchEvent(typing);
    expect(typing.defaultPrevented).withContext('打字時按住').toBeFalse();
  });

  for (const [name, init] of [['選字中', { isComposing: true }], ['Safari 確定選字（只有 keyCode 229）', { keyCode: 229 }]] as Array<[string, KeyboardEventInit]>) {
    it(`鍵盤（可輸入模式）：${name}的 Enter、↑↓、Tab、空白鍵、Esc 交給輸入法，清單和打的字都留著`, () => {
      const r = render({ searchable: true }, 'a');
      const input = r.trigger() as HTMLInputElement;
      input.focus();
      input.value = 'an';
      input.dispatchEvent(new Event('input'));
      r.f.detectChanges();
      appTick();
      key(r, 'ArrowDown');
      expect(activeLabel()).toBe('Banana');
      const outer = jasmine.createSpy('outer');
      document.addEventListener('keydown', outer);
      try {
        for (const k of ['Enter', 'ArrowDown', 'ArrowUp', 'Tab', ' ', 'Escape']) {
          outer.calls.reset();
          const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
          input.dispatchEvent(e);
          r.f.detectChanges();
          appTick();
          expect(e.defaultPrevented).withContext(k).toBeFalse();
          expect(panel()).withContext(k).not.toBeNull();
          expect(input.value).withContext(k).toBe('an');
          expect(activeLabel()).withContext(k).toBe('Banana');
          expect(r.f.componentInstance.value()).withContext(k).toBe('a');
          expect(document.activeElement).withContext(k).toBe(input);
          if (k === 'Escape' || k === 'Enter') expect(outer).withContext(`${k} 不往外傳`).not.toHaveBeenCalled();
        }
        outer.calls.reset();
        for (const code of ['Enter', 'Escape']) {
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Process', code, bubbles: true, cancelable: true, ...init }));
        }
        expect(outer).withContext('key 是 Process 的 Enter、Esc 也不往外傳').not.toHaveBeenCalled();
      } finally {
        document.removeEventListener('keydown', outer);
      }
      // 選完字：Enter 照舊選定
      key(r, 'Enter');
      expect(r.f.componentInstance.value()).toBe('b');
      expect(panel()).toBeNull();
    });
  }

  it('鍵盤（可輸入模式、開著）：空白鍵是打字，不選定、不關清單，可以搜名稱裡有空白的選項', () => {
    const r = render({ searchable: true, options: [{ value: 'x', label: 'New York' }, { value: 'y', label: 'Newark' }] }, 'y');
    const input = r.trigger() as HTMLInputElement;
    const type = (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      r.f.detectChanges();
      appTick();
    };
    type('new');
    expect(options().length).toBe(2);
    expect(activeLabel()).toBeUndefined();
    expect(key(r, ' ').defaultPrevented).withContext('還沒移到選項也打得出來').toBeFalse();
    expect(panel()).withContext('還沒移到選項，清單也開著').not.toBeNull();
    expect(input.value).withContext('打的字還在').toBe('new');
    key(r, 'ArrowDown');
    expect(activeLabel()).toBe('New York');
    expect(key(r, ' ').defaultPrevented).withContext('打得出來').toBeFalse();
    expect(panel()).withContext('清單還開著').not.toBeNull();
    expect(r.f.componentInstance.value()).withContext('沒有選定').toBe('y');
    type('new y');
    expect(options().map((o) => o.textContent!.trim())).toEqual(['New York']);
    key(r, 'ArrowDown');
    key(r, 'Enter');
    expect(r.f.componentInstance.value()).toBe('x');
    r.f.destroy();
  });

  it('鍵盤沒辦法清除選值：清除鈕不在 Tab 順序裡，Delete、Backspace 也清不掉', () => {
    const r = render({ clearable: true }, 'a');
    expect((r.host.querySelector('.select-clear') as HTMLButtonElement).tabIndex).toBe(-1);
    key(r, 'Delete');
    key(r, 'Backspace');
    expect(r.f.componentInstance.value()).toBe('a');
    r.f.destroy();

    const s = render({ clearable: true, searchable: true }, 'a');
    const input = s.trigger() as HTMLInputElement;
    key(s, 'Backspace');
    input.value = '';
    input.dispatchEvent(new Event('input'));
    s.f.detectChanges();
    appTick();
    key(s, 'Delete');
    key(s, 'Escape');
    expect(s.f.componentInstance.value()).withContext('可輸入模式把字刪光再離開').toBe('a');
    expect(input.value).toBe('Apple');
  });

  it('可輸入模式的輸入框沒有標籤，只有 placeholder（預設「請選擇」）', () => {
    const input = render({ searchable: true }).trigger() as HTMLInputElement;
    expect(input.placeholder).toBe('請選擇');
    expect(input.hasAttribute('aria-label')).toBeFalse();
    expect(input.hasAttribute('aria-labelledby')).toBeFalse();
    expect(input.labels?.length ?? 0).toBe(0);
  });

  it('停用時 Tab 跳過它', () => {
    expect(render({ disabled: true }).trigger().hasAttribute('tabindex')).toBeFalse();
    expect((render({ disabled: true, searchable: true }).trigger() as HTMLInputElement).disabled).toBeTrue();
    expect(render().trigger().getAttribute('tabindex')).toBe('0');
  });

  it('不可輸入模式：role="combobox"、aria-expanded 跟著開關、停用加 aria-disabled；沒有 aria-controls、aria-activedescendant', () => {
    const r = render();
    const t = r.trigger();
    expect(t.getAttribute('role')).toBe('combobox');
    expect(t.getAttribute('aria-expanded')).toBe('false');
    key(r, 'ArrowDown');
    expect(t.getAttribute('aria-expanded')).toBe('true');
    expect(t.hasAttribute('aria-controls')).toBeFalse();
    expect(t.hasAttribute('aria-activedescendant')).toBeFalse();
    expect(t.hasAttribute('aria-disabled')).toBeFalse();
    expect(render({ disabled: true }).trigger().getAttribute('aria-disabled')).toBe('true');
  });

  it('清單裡的選項沒有連到選取框：選項是一般按鈕，沒有 role="option"、id', () => {
    const r = render();
    key(r, 'ArrowDown');
    for (const opt of options()) {
      expect(opt.hasAttribute('role')).toBeFalse();
      expect(opt.id).toBe('');
    }
    expect(panel()!.querySelector('[role="listbox"]')).toBeNull();
  });

  it('可輸入模式：一般文字輸入框，沒有 role="combobox"、aria-expanded', () => {
    const t = render({ searchable: true }).trigger() as HTMLInputElement;
    expect(t.tagName).toBe('INPUT');
    expect(t.type).toBe('text');
    expect(t.hasAttribute('role')).toBeFalse();
    expect(t.hasAttribute('aria-expanded')).toBeFalse();
  });

  it('放進欄位也沒有名稱：沒有 aria-label、aria-labelledby，不在 label 裡', () => {
    const f = TestBed.createComponent(SelectInFieldHostComponent);
    f.nativeElement.classList.add('sel-test-host');
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    const t = f.nativeElement.querySelector('.select-field--readonly') as HTMLElement;
    expect(f.nativeElement.textContent).toContain('類別');
    expect(t.hasAttribute('aria-label')).toBeFalse();
    expect(t.hasAttribute('aria-labelledby')).toBeFalse();
    expect(t.closest('label')).toBeNull();
  });

  it('錯誤訊息沒有連到選取框：沒有 aria-describedby、aria-errormessage、aria-invalid', async () => {
    for (const searchable of [false, true]) {
      const r = render({ errorMessage: '必填', searchable });
      await nextFrame();
      expect(document.body.querySelector('app-form-error-portal')).not.toBeNull();
      const t = r.trigger();
      expect(t.hasAttribute('aria-describedby')).withContext(`searchable=${searchable}`).toBeFalse();
      expect(t.hasAttribute('aria-errormessage')).withContext(`searchable=${searchable}`).toBeFalse();
      expect(t.hasAttribute('aria-invalid')).withContext(`searchable=${searchable}`).toBeFalse();
      r.f.destroy();
    }
  });

  it('可以這樣做：searchable 打字時打開清單，依名稱篩選，不分大小寫', () => {
    const r = render({ searchable: true });
    const input = r.trigger() as HTMLInputElement;
    input.value = 'AN';
    input.dispatchEvent(new Event('input'));
    r.f.detectChanges();
    appTick();
    expect(panel()).not.toBeNull();
    expect(options().map((o) => o.textContent!.trim())).toEqual(['Banana', 'Durian']);
  });

  it('不要這樣做：選項名稱太長，清單跟選取框一樣寬，用刪節號切掉', () => {
    const r = render({ options: [LONG, ...OPTS] });
    click(r);
    finishAnimations();
    // 刪節號畫在選項的文字層：按鈕是 flex，字直接放在按鈕裡時只會被切斷、不畫「…」（2026-12-22 UX-11 修正，
    // 之前量按鈕本身的 text-overflow 與溢出，兩個都成立但畫面上沒有「…」）
    const opt = options()[0];
    const label = opt.querySelector('.panel-option__label') as HTMLElement;
    expect(css(label).textOverflow).toBe('ellipsis');
    expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
    expect(opt.scrollWidth).toBeLessThanOrEqual(opt.clientWidth + 1);
    expect(Math.abs(panel()!.getBoundingClientRect().width - r.box.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
  });
});

/* ── 改值不能讓整頁更新往後延（ds-angular v0.21.33 回歸）──
 * v0.21.33 在建構子加了一個 effect，值一變就同步給面板。effect 被弄髒時會排一個 microtask，
 * 排著的期間 NgZone 不算穩定，ApplicationRef.tick 往後延；ngModel 又是第一次 CD 之後才非同步寫值。
 * 結果掛在 appRef 上的浮層（表單錯誤提示）在同一拍裡畫不出來，平台的元件測試在 detectChanges 後
 * 立刻斷言就讀到空白。改成改值時直接同步（_setValue），不排任何工作。 */
const SYNC_OPTS: SelectOption[] = [
  { value: 'a', label: '甲' },
  { value: 'b', label: '乙' },
];

@Component({
  standalone: true,
  imports: [SelectComponent, FormsModule, ErrorTooltipDirective],
  template: `
    <app-select [options]="opts" [ngModel]="v"></app-select>
    <input data-case="field" [appErrorTooltip]="err" />
  `,
})
class SelectWithErrorTooltipHostComponent {
  opts = SYNC_OPTS;
  v: string | null = 'a';
  err = '';
}

describe('SelectComponent — 改值不讓整頁更新往後延', () => {
  afterEach(() => document.body.querySelectorAll('app-form-error-portal, app-select-panel').forEach(e => e.remove()));

  it('writeValue 之後 NgZone 沒有排隊中的 microtask', async () => {
    await TestBed.configureTestingModule({ imports: [SelectComponent] }).compileComponents();
    const f = TestBed.createComponent(SelectComponent);
    f.componentRef.setInput('options', SYNC_OPTS);
    f.detectChanges();
    await f.whenStable();
    const zone = TestBed.inject(NgZone);
    zone.run(() => f.componentInstance.writeValue('b'));
    expect(zone.hasPendingMicrotasks).toBeFalse();
    expect(f.componentInstance.value()).toBe('b');
    f.destroy();
  });

  it('同一輪裡打開錯誤提示又寫值：這一輪結束時錯誤提示就畫出文字（平台 p2-1 公司手機的情境）', async () => {
    await TestBed.configureTestingModule({ imports: [SelectWithErrorTooltipHostComponent] }).compileComponents();
    const f = TestBed.createComponent(SelectWithErrorTooltipHostComponent);
    f.detectChanges();
    await f.whenStable();
    const select = f.debugElement.query(By.directive(SelectComponent)).componentInstance as SelectComponent;
    const zone = TestBed.inject(NgZone);
    zone.run(() => {
      f.componentInstance.err = '格式不對';
      f.detectChanges();      // 錯誤提示浮層在這裡建立、掛上 appRef，要等這一輪結束的整頁更新才畫字
      select.writeValue('b'); // 同一輪裡 ngModel 把值寫進選取框
    });
    const portal = document.body.querySelector('app-form-error-portal');
    expect(portal).not.toBeNull();
    expect((portal?.textContent ?? '').trim()).toContain('格式不對');
    f.destroy();
  });

  it('面板開著時從外面改值，面板跟著標示新的值（原本 effect 負責的事）', async () => {
    await TestBed.configureTestingModule({ imports: [SelectComponent] }).compileComponents();
    const f = TestBed.createComponent(SelectComponent);
    f.componentRef.setInput('options', SYNC_OPTS);
    f.componentInstance.writeValue('a');
    f.detectChanges();
    f.componentInstance.open();
    const appRef = TestBed.inject(ApplicationRef);
    appRef.tick();
    const selected = () =>
      Array.from(document.body.querySelectorAll('.panel-option--selected')).map(e => (e.textContent ?? '').trim());
    expect(selected()).toEqual(['甲']);
    f.componentInstance.writeValue('b');
    appRef.tick();
    expect(selected()).toEqual(['乙']);
    f.destroy();
  });

  it('面板開著時按清除鈕：面板不關，也不再標任何選項', async () => {
    await TestBed.configureTestingModule({ imports: [SelectComponent] }).compileComponents();
    const f = TestBed.createComponent(SelectComponent);
    f.componentRef.setInput('options', SYNC_OPTS);
    f.componentRef.setInput('clearable', true);
    f.componentInstance.writeValue('a');
    f.detectChanges();
    f.componentInstance.open();
    const appRef = TestBed.inject(ApplicationRef);
    appRef.tick();
    const selected = () =>
      Array.from(document.body.querySelectorAll('.panel-option--selected')).map(e => (e.textContent ?? '').trim());
    expect(selected()).toEqual(['甲']);
    const clear = (f.nativeElement as HTMLElement).querySelector('.select-clear') as HTMLButtonElement;
    expect(clear).withContext('清除鈕要出現').not.toBeNull();
    clear.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    appRef.tick();
    expect(f.componentInstance.isOpen()).withContext('面板還開著').toBeTrue();
    expect(document.body.querySelector('app-select-panel')).withContext('面板還在畫面上').not.toBeNull();
    expect(f.componentInstance.value()).toBeNull();
    expect(selected()).toEqual([]);
    f.destroy();
  });
});

describe('SelectComponent — 箭頭顏色', () => {
  afterEach(() => { delete document.documentElement.dataset['theme']; });

  it('用淺灰 --text/disabled，跟下拉輸入框一致：淺色 #939393、深色 #6b7480，選了值也一樣', async () => {
    await TestBed.configureTestingModule({ imports: [SelectComponent] }).compileComponents();
    const f = TestBed.createComponent(SelectComponent);
    document.body.appendChild(f.nativeElement as HTMLElement);
    f.componentRef.setInput('options', [{ value: 'a', label: 'Apple' }]);
    const arrow = () => getComputedStyle((f.nativeElement as HTMLElement).querySelector('.select-arrow')!).color;
    for (const value of ['', 'a']) {
      f.componentInstance.writeValue(value);
      f.detectChanges();
      delete document.documentElement.dataset['theme'];
      expect(arrow()).withContext(`淺色「${value}」`).toBe('rgb(147, 147, 147)');
      document.documentElement.dataset['theme'] = 'dark';
      expect(arrow()).withContext(`深色「${value}」`).toBe('rgb(107, 116, 128)');
    }
    f.destroy();
    (f.nativeElement as HTMLElement).remove();
  });
});
