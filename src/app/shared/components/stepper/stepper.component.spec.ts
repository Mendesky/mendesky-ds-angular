import { TestBed, ComponentFixture } from '@angular/core/testing';
import { StepperComponent, NavSection } from './stepper.component';

/**
 * Nav variant：非展開（收合）的大項，其子項清單是 CSS 收合（height 0 + overflow hidden），
 * 但 <button> 仍在 DOM → 若可聚焦，Tab 會跳進隱藏子項、焦點「消失」，使用者要多按幾次才到下一大項。
 * 修正：收合的 .sn-sub-collapse 設 inert（移出 tab 順序 + AT），Tab 直接跳到下一大項。
 */
describe('StepperComponent — nav variant 收合子項不佔 tab 順序', () => {
  let fixture: ComponentFixture<StepperComponent>;
  let comp: StepperComponent;

  const sections: NavSection[] = [{
    pages: [
      { id: 'p1', num: '1', label: '成員資料', subItems: [{ id: 'p1-1', label: '基本資料' }, { id: 'p1-2', label: '聯絡人' }] },
      { id: 'p2', num: '2', label: '設定', subItems: [{ id: 'p2-1', label: '通知' }] },
    ],
  }];

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StepperComponent] });
    fixture = TestBed.createComponent(StepperComponent);
    comp = fixture.componentInstance;
    comp.variant = 'nav';
    comp.navSections = sections;
    comp.activePage = 'p1';
    comp.expandedPageIds = ['p1']; // 只有 p1 展開；p2 收合
    fixture.detectChanges();
  });

  function collapses(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.sn-sub-collapse'));
  }

  it('展開的大項（p1）子項 collapse 不 inert（可 Tab 進入可見子項）', () => {
    expect(collapses()[0].hasAttribute('inert')).toBeFalse();
  });

  it('收合的大項（p2）子項 collapse 設 inert（Tab 跳過隱藏子項，直接到下一大項）', () => {
    expect(collapses()[1].hasAttribute('inert')).toBeTrue();
  });

  it('切換展開狀態 → inert 隨之更新', () => {
    // OnPush：直接改 plain 屬性 fixture.detectChanges() 偵測不到，須用 setInput 走 Angular 的
    // input 綁定機制（見 carousel-dot / modal-close-btn 同類修正）。
    fixture.componentRef.setInput('expandedPageIds', ['p2']); // 改成 p2 展開、p1 收合
    fixture.detectChanges();
    expect(collapses()[0].hasAttribute('inert')).toBeTrue();
    expect(collapses()[1].hasAttribute('inert')).toBeFalse();
  });
});

describe('StepperComponent — nav variant 頁碼的紅色警告', () => {
  const RED = 'rgb(201, 72, 72)';
  let fixture: ComponentFixture<StepperComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StepperComponent] });
    fixture = TestBed.createComponent(StepperComponent);
  });

  function isRed(inputs: Partial<Pick<StepperComponent, 'activePage' | 'sectionStatuses' | 'validationTriggeredIds' | 'lockedPageIds'>>): boolean {
    const all = {
      variant: 'nav',
      navSections: [{ pages: [{ id: 'p1', num: '1', label: '資料' }, { id: 'p2', num: '2', label: '項目', subItems: [{ id: 'p2-1', label: '方案' }] }] }],
      activePage: 'p1',
      lockedPageIds: [],
      ...inputs,
    };
    for (const [k, v] of Object.entries(all)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    const num = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.sn-pill-num')[1];
    num.style.transition = 'none';
    return getComputedStyle(num).borderTopColor === RED;
  }

  it('小節都完成、整頁還沒完成 → 變紅（in-progress、empty 都是）', () => {
    for (const p2 of ['in-progress', 'empty']) {
      expect(isRed({ sectionStatuses: { p2, 'p2-1': 'complete' }, validationTriggeredIds: ['p2'] })).withContext(p2).toBeTrue();
    }
  });

  it('傳了整頁的狀態、只有小節被標警告（頁的代號沒觸發驗證）→ 照樣變紅', () => {
    for (const p2 of ['in-progress', 'empty']) {
      expect(isRed({ sectionStatuses: { p2, 'p2-1': 'empty' }, validationTriggeredIds: ['p2-1'] })).withContext(p2).toBeTrue();
    }
  });

  it('整頁已完成 → 不變紅', () => {
    expect(isRed({ sectionStatuses: { p2: 'complete', 'p2-1': 'complete' }, validationTriggeredIds: ['p2'] })).toBeFalse();
  });

  it('只傳小節的狀態、沒傳整頁的 → 只看小節：都完成不變紅，有未完成的才變紅', () => {
    expect(isRed({ sectionStatuses: { 'p2-1': 'complete' }, validationTriggeredIds: ['p2', 'p2-1'] })).toBeFalse();
    expect(isRed({ sectionStatuses: { 'p2-1': 'empty' }, validationTriggeredIds: ['p2-1'] })).toBeTrue();
  });

  it('沒觸發驗證、目前所在的頁、還沒解鎖的頁 → 不變紅', () => {
    const sectionStatuses = { p2: 'in-progress', 'p2-1': 'complete' };
    expect(isRed({ sectionStatuses, validationTriggeredIds: [] })).withContext('沒觸發驗證').toBeFalse();
    expect(isRed({ sectionStatuses, validationTriggeredIds: ['p2'], activePage: 'p2' })).withContext('目前所在的頁').toBeFalse();
    expect(isRed({ sectionStatuses, validationTriggeredIds: ['p2'], activePage: 'p2-1' })).withContext('目前在它的小節').toBeFalse();
    expect(isRed({ sectionStatuses, validationTriggeredIds: ['p2'], lockedPageIds: ['p2'] })).withContext('還沒解鎖').toBeFalse();
  });
});
