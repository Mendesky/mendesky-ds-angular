import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PersonInfoComponent } from './person-info.component';

@Component({
  standalone: true,
  imports: [PersonInfoComponent],
  template: `<div class="box" style="display:flex;width:200px;">
    <app-person-info name="歐陽安安安安安安安安安安安安" [departments]="['名稱很長很長很長很長很長的單位', '一組']" jobTitle="名稱很長很長的職稱" extension="12345"></app-person-info>
  </div>`,
})
class NarrowComponent {}

/** 文字實際畫到的最右邊。元素的框會被容器限制住，要量文字本身才看得出有沒有跑出去 */
function textRight(el: Element): number {
  const range = document.createRange();
  range.selectNodeContents(el);
  return Math.max(...Array.from(range.getClientRects(), (r) => r.right));
}

@Component({
  standalone: true,
  imports: [PersonInfoComponent],
  template: `<div class="box" style="width:200px;white-space:nowrap;">
    <app-person-info name="Maximiliana-Bartholomew-Featherstonehaugh" jobTitle="Internationalisierungsbeauftragte" note="歐陽安安安安安安安安安安安安安安安安安安"></app-person-info>
  </div>`,
})
class LongWordComponent {}

describe('PersonInfoComponent', () => {
  let fixture: ComponentFixture<PersonInfoComponent>;
  let host: HTMLElement;

  function render(inputs: Partial<Record<'name' | 'photo' | 'jobTitle' | 'extension' | 'note', string>> & { departments?: string[] | null }): void {
    for (const [k, v] of Object.entries({ name: '陳安安', ...inputs })) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
  }
  const text = (sel: string) => Array.from(host.querySelectorAll<HTMLElement>(sel), (e) => e.textContent!.trim());
  const rect = (sel: string) => host.querySelector(sel)!.getBoundingClientRect();

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PersonInfoComponent] });
    fixture = TestBed.createComponent(PersonInfoComponent);
    host = fixture.nativeElement;
  });

  it('資料齊全：單位標籤在姓名上面，職稱和分機在姓名後面', () => {
    render({ departments: ['台北', '一組'], jobTitle: '組長', extension: '123', note: '代理中' });
    expect(text('app-label')).toEqual(['台北', '一組']);
    expect(text('.ds-person__name')).toEqual(['陳安安']);
    expect(text('.ds-person__details')).toEqual(['組長・分機 123', '代理中']);
    expect(rect('app-label').bottom).toBeLessThanOrEqual(rect('.ds-person__name').top);
    expect(rect('.ds-person__details').left).toBeGreaterThanOrEqual(rect('.ds-person__name').right);
  });

  it('只有姓名：其他段都不出現，姓名跟頭像上下置中', () => {
    render({});
    expect(host.querySelectorAll('.ds-person__units, .ds-person__details').length).toBe(0);
    const name = rect('.ds-person__name');
    const avatar = rect('app-avatar');
    expect(Math.abs((name.top + name.bottom) / 2 - (avatar.top + avatar.bottom) / 2)).toBeLessThanOrEqual(1);
  });

  it('只有職稱或只有分機時沒有多餘的「・」', () => {
    render({ jobTitle: '組長' });
    expect(text('.ds-person__details')).toEqual(['組長']);
    render({ jobTitle: '', extension: '123' });
    expect(text('.ds-person__details')).toEqual(['分機 123']);
  });

  it('單位是空字串、空白或 null 時不畫空標籤', () => {
    render({ departments: ['', ' ', '一組'] });
    expect(text('app-label')).toEqual(['一組']);
    render({ departments: null });
    expect(host.querySelector('.ds-person__units')).toBeNull();
  });

  it('頭像 44px，顯示姓名最後兩個字；有照片時換成照片', () => {
    render({});
    expect([rect('app-avatar > *').width, rect('app-avatar > *').height]).toEqual([44, 44]);
    expect(text('app-avatar')).toEqual(['安安']);
    expect(host.querySelector('img')).toBeNull();
    const photo = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
    render({ photo });
    expect(host.querySelector('img')!.getAttribute('src')).toBe(photo);
  });

  it('照片載入失敗時，頭像顯示姓名取的字', async () => {
    render({ photo: 'data:image/gif;base64,AAAA' });
    const img = host.querySelector('img')!;
    if (!img.complete) await new Promise((done) => img.addEventListener('error', done, { once: true }));
    fixture.detectChanges();
    expect(host.querySelector('img')).toBeNull();
    expect(text('app-avatar')).toEqual(['安安']);
  });

  it('職稱、分機、備註只有空白時不畫空行', () => {
    render({ jobTitle: ' ', extension: ' ', note: ' ' });
    expect(host.querySelector('.ds-person__details')).toBeNull();
  });

  it('粗細固定：放在粗體的外層裡，姓名 500，其他 400', () => {
    host.style.fontWeight = '700';
    render({ departments: ['台北'], jobTitle: '組長', note: '代理中' });
    const weights = (sel: string) => Array.from(host.querySelectorAll(sel), (e) => getComputedStyle(e).fontWeight);
    expect(weights('.ds-person__name')).toEqual(['500']);
    expect(weights('.ds-person__details, .label__text, .avatar-label')).toEqual(['400', '400', '400', '400']);
  });

  it('報讀軟體不念頭像，姓名只念一次', () => {
    render({ jobTitle: '組長' });
    expect(host.querySelector('app-avatar')!.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('.ds-person__name')!.closest('[aria-hidden]')).toBeNull();
  });

  it('字級固定，不跟著外層放大', () => {
    host.style.fontSize = '30px';
    render({ departments: ['台北'], jobTitle: '組長' });
    const size = (sel: string) => getComputedStyle(host.querySelector(sel)!).fontSize;
    expect(['.label__text', '.ds-person__name', '.ds-person__details', '.avatar-label'].map(size)).toEqual(['14px', '14px', '12px', '16px']);
  });

  it('不取得焦點', () => {
    render({ departments: ['台北'], extension: '123' });
    expect(host.querySelector('button, a, [tabindex]')).toBeNull();
  });

  it('窄的地方換行：不超出容器，頭像不被擠扁', () => {
    const narrow = TestBed.createComponent(NarrowComponent);
    narrow.detectChanges();
    const el: HTMLElement = narrow.nativeElement;
    const right = el.querySelector('.box')!.getBoundingClientRect().right;
    for (const part of Array.from(el.querySelectorAll('.label, .label__text, .ds-person__name, .ds-person__details'))) {
      expect(part.getBoundingClientRect().right).withContext(part.className).toBeLessThanOrEqual(right + 0.5);
    }
    expect(el.querySelector('app-avatar > *')!.getBoundingClientRect().width).toBe(44);
  });

  it('長的英文字會斷開，外層設了不換行也一樣', () => {
    const long = TestBed.createComponent(LongWordComponent);
    long.detectChanges();
    const el: HTMLElement = long.nativeElement;
    const right = el.querySelector('.box')!.getBoundingClientRect().right;
    const parts = Array.from(el.querySelectorAll('.ds-person__name, .ds-person__details'));
    expect(parts.length).toBe(3);
    for (const part of parts) expect(textRight(part)).withContext(part.textContent!).toBeLessThanOrEqual(right + 0.5);
  });
});
