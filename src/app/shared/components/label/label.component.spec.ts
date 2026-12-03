import { TestBed, ComponentFixture } from '@angular/core/testing';
import { LabelComponent } from './label.component';

describe('LabelComponent', () => {
  let fixture: ComponentFixture<LabelComponent>;
  let component: LabelComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LabelComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LabelComponent);
    component = fixture.componentInstance;
  });

  it('預設不換行：hostClasses 不含 label--wrap', () => {
    expect(component.hostClasses['label--wrap']).toBeFalsy();
  });

  it('wrap=true 時套用 label--wrap，允許長文字折行', () => {
    component.wrap = true;
    expect(component.hostClasses['label--wrap']).toBeTrue();
  });

  it('wrap=true 的 label 實際 computed white-space 不是 nowrap（外框換行修正）', () => {
    component.wrap = true;
    component.text = '使用者回饋：希望下個版本能支援批次匯入與匯出，並保留目前設定好的篩選條件。';
    fixture.detectChanges();
    const labelEl = fixture.nativeElement.querySelector('.label') as HTMLElement;
    expect(getComputedStyle(labelEl).whiteSpace).not.toBe('nowrap');
  });
});

describe('LabelComponent — 類別標示 variant（Purple / GreenOutline）', () => {
  let fixture: ComponentFixture<LabelComponent>;
  let component: LabelComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LabelComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LabelComponent);
    component = fixture.componentInstance;
  });

  it('Purple：實心紫底白字', () => {
    component.color = 'Purple';
    expect(component.hostClasses['label--purple']).toBeTrue();
    expect(component.textClass).toBe('text--white');
    expect(component.iconColorClass).toBe('icon--white');
  });

  it('GreenOutline：白底綠框綠字', () => {
    component.color = 'GreenOutline';
    expect(component.hostClasses['label--green-outline']).toBeTrue();
    expect(component.textClass).toBe('text--green');
    expect(component.iconColorClass).toBe('icon--green');
  });

  it('GreenOutline 的字重 600 由 DS 這一格提供，不需呼叫端補', () => {
    component.color = 'GreenOutline';
    component.size = 'S';
    component.text = '精選';
    fixture.detectChanges();
    const textEl = fixture.nativeElement.querySelector('.label__text') as HTMLElement;
    expect(getComputedStyle(textEl).fontWeight).toBe('600');
  });

  it('GreenOutline 框與字同色（#5a8c2c）', () => {
    component.color = 'GreenOutline';
    component.text = '精選';
    fixture.detectChanges();
    const labelEl = fixture.nativeElement.querySelector('.label') as HTMLElement;
    const textEl = fixture.nativeElement.querySelector('.label__text') as HTMLElement;
    expect(getComputedStyle(labelEl).borderTopColor).toBe('rgb(90, 140, 44)');
    expect(getComputedStyle(textEl).color).toBe('rgb(90, 140, 44)');
  });

  it('Salmon90：深鮭魚底（#794234）白字，跟 Salmon 分得開', () => {
    component.color = 'Salmon90';
    component.text = '標籤';
    expect(component.hostClasses['label--salmon90']).toBeTrue();
    expect(component.textClass).toBe('text--white');
    expect(component.iconColorClass).toBe('icon--white');
    fixture.detectChanges();
    const labelEl = fixture.nativeElement.querySelector('.label') as HTMLElement;
    expect(getComputedStyle(labelEl).backgroundColor).toBe('rgb(121, 66, 52)');
  });

  it('三張顏色對照表的 key 完全一致——新增 variant 只改其中一張會被抓出來', () => {
    const colorKeys = Object.keys((component as any).COLOR_CSS).sort();
    const textKeys  = Object.keys((component as any).TEXT_CLASS).sort();
    const iconKeys  = Object.keys((component as any).ICON_CLASS).sort();
    expect(textKeys).toEqual(colorKeys);
    expect(iconKeys).toEqual(colorKeys);
  });

  it('每個 variant 都解析得出 class，不會產生 undefined', () => {
    const colors = Object.keys((component as any).COLOR_CSS) as (typeof component.color)[];
    for (const c of colors) {
      component.color = c;
      expect(Object.keys(component.hostClasses)).not.toContain('undefined');
      expect(component.textClass).toBeDefined();
      expect(component.iconColorClass).toBeDefined();
    }
  });
});

/**
 * 本體規格 label.ts 的「部位」「狀態」「無障礙」「不要這樣做」寫明的畫面與報讀。
 */
describe('LabelComponent — 規格寫明的部位、狀態與報讀', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LabelComponent] }).compileComponents();
  });

  afterEach(() => document.body.querySelectorAll('.label-test-host').forEach((el) => el.remove()));

  function render(inputs: Record<string, unknown> = {}, width?: number) {
    const f = TestBed.createComponent(LabelComponent);
    for (const [key, value] of Object.entries(inputs)) f.componentRef.setInput(key, value);
    const wrap = document.createElement('div');
    wrap.className = 'label-test-host';
    if (width) wrap.style.width = `${width}px`;
    wrap.appendChild(f.nativeElement);
    document.body.appendChild(wrap);
    f.detectChanges();
    const host = f.nativeElement as HTMLElement;
    return { host, box: host.querySelector('.label') as HTMLElement };
  }

  const LONG = '這是一段比外層還要寬很多的標籤文字，用來看換行與截斷';

  it('外框圓角 4px；內距 L > M > S > XS = XXS；XXS 的字 12px、500', () => {
    const pad = (size: string) => {
      const s = getComputedStyle(render({ size }).box);
      return parseFloat(s.paddingTop) + parseFloat(s.paddingLeft);
    };
    expect(getComputedStyle(render().box).borderTopLeftRadius).toBe('4px');
    expect(pad('L')).toBeGreaterThan(pad('M'));
    expect(pad('M')).toBeGreaterThan(pad('S'));
    expect(pad('S')).toBeGreaterThan(pad('XS'));
    expect(pad('XS')).toBe(pad('XXS'));
    const text = getComputedStyle(render({ size: 'XXS' }).box.querySelector('.label__text') as HTMLElement);
    expect(text.fontSize).toBe('12px');
    expect(text.fontWeight).toBe('500');
  });

  it('預設文字是「Label」', () => {
    expect(render().box.querySelector('.label__text')!.textContent!.trim()).toBe('Label');
  });

  it('左側圖示：showLeftIcon 畫內建打勾；只給 leftIconName 也會畫那個圖示；都是 16px', () => {
    const builtin = render({ showLeftIcon: true }).box.querySelector('.label__icon svg')!;
    expect(builtin.getBoundingClientRect().width).toBe(16);
    const named = render({ leftIconName: 'Close' }).box.querySelector('.label__icon app-icon') as HTMLElement;
    expect(named).not.toBeNull();
    expect(named.getBoundingClientRect().width).toBe(16);
  });

  it('左右圖示的顏色跟著文字色', () => {
    for (const color of ['Red', 'SoftBlue', 'GreenOutline']) {
      const { box } = render({ color, showLeftIcon: true, showRightIcon: true });
      const textColor = getComputedStyle(box.querySelector('.label__text') as HTMLElement).color;
      box.querySelectorAll('.label__icon').forEach((icon) => expect(getComputedStyle(icon).color).withContext(color).toBe(textColor));
    }
  });

  it('編號：16px 的小圓，裡面固定是「01」', () => {
    const badge = render({ showNumberedList: true, text: '第三項' }).box.querySelector('.label__number-badge') as HTMLElement;
    expect(badge.textContent!.trim()).toBe('01');
    expect(badge.getBoundingClientRect().width).toBe(16);
  });

  it('右側圖示是三個點', () => {
    expect(render({ showRightIcon: true }).box.querySelectorAll('.label__icon circle').length).toBe(3);
  });

  it('單行（預設）：不換行、不縮小，比外層寬也照樣撐寬', () => {
    const { box } = render({ text: LONG }, 100);
    expect(box.getBoundingClientRect().width).toBeGreaterThan(100);
    expect(box.getBoundingClientRect().height).toBeLessThan(40);
  });

  it('換行：最寬到外層的寬，放不下換行', () => {
    const { box } = render({ text: LONG, wrap: true }, 100);
    expect(box.getBoundingClientRect().width).toBeLessThanOrEqual(100);
    expect(box.getBoundingClientRect().height).toBeGreaterThan(40);
  });

  it('截斷：最寬到外層的寬，多的字變「…」，文字內容仍是全文', () => {
    const { box } = render({ text: LONG, truncate: true }, 100);
    const text = box.querySelector('.label__text') as HTMLElement;
    expect(box.getBoundingClientRect().width).toBeLessThanOrEqual(100);
    expect(getComputedStyle(text).textOverflow).toBe('ellipsis');
    expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
    expect(text.textContent!.trim()).toBe(LONG);
  });

  it('沒有 role 與 aria-* 屬性；leftIconName 的圖示 aria-hidden', () => {
    const { host } = render({ leftIconName: 'Close', showNumberedList: true, showRightIcon: true });
    const all = [host, ...Array.from(host.querySelectorAll('*'))];
    const owners = all.filter((el) => Array.from(el.attributes).some((a) => a.name === 'role' || a.name.startsWith('aria-')));
    expect(owners.map((el) => el.tagName.toLowerCase())).toEqual(['svg']);
    expect(owners[0].closest('app-icon')).not.toBeNull();
    expect(owners[0].getAttribute('aria-hidden')).toBe('true');
  });
});
