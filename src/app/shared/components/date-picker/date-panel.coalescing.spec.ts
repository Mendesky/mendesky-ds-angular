import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DatePanelComponent } from './date-panel.component';
import { COALESCING_PROVIDERS, attachWithAutoDetect, waitFrames } from '../../testing/coalescing';

/**
 * 使用端開了合併檢查（eventCoalescing）時，換格子（月→年、年→月、月→日、日→月）後焦點要落在新格子上。
 * 新格子在 @if 裡，要等這次點擊的畫面更新後才存在。之前用 setTimeout(0) 聚焦：它比合併後的那次更新早跑，
 * 聚焦到舊格子；舊格子接著被拿掉，焦點掉到 body，年份清單也不會捲到目前的年份。
 */
describe('DatePanelComponent — 合併檢查下換格子，焦點落在新格子', () => {
  let fixture: ComponentFixture<DatePanelComponent>;
  let cleanup: () => void;
  let el: HTMLElement;

  async function setup(inputs: Partial<DatePanelComponent>): Promise<void> {
    fixture = TestBed.createComponent(DatePanelComponent);
    Object.assign(fixture.componentInstance, inputs);
    el = fixture.nativeElement as HTMLElement;
    cleanup = attachWithAutoDetect(fixture);
    await waitFrames(3); // 打開時的聚焦（ngAfterViewInit）做完
  }

  const grid = (cls: string) => el.querySelector(`.dp-panel__${cls}[role="listbox"]`) as HTMLElement | null;
  const cellButton = (gridEl: HTMLElement, text: string) =>
    Array.from(gridEl.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
  const focusIn = (gridEl: HTMLElement | null) => !!gridEl && gridEl.contains(document.activeElement);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DatePanelComponent],
      providers: [...COALESCING_PROVIDERS],
    }).compileComponents();
  });

  afterEach(() => cleanup());

  it('月曆點年份標題 → 焦點在年份清單裡目前的年份', async () => {
    await setup({ mode: 'day', minYear: 100, maxYear: 115, initYear: 110, initMonth: 5 });
    expect(focusIn(grid('month-grid'))).withContext('前提：焦點在月份格').toBeTrue();

    (el.querySelector('.dp-panel__year-toggle') as HTMLButtonElement).click();
    await waitFrames(4);

    expect(focusIn(grid('year-grid'))).withContext('焦點在年份清單').toBeTrue();
    expect((document.activeElement as HTMLElement).textContent?.trim()).toBe('110 年');
  });

  it('年份清單選年 → 回月曆，焦點在月份格', async () => {
    await setup({ mode: 'day', minYear: 100, maxYear: 115, initYear: 110, initMonth: 5 });
    (el.querySelector('.dp-panel__year-toggle') as HTMLButtonElement).click();
    await waitFrames(4);

    cellButton(grid('year-grid')!, '112 年').click();
    await waitFrames(4);

    expect(focusIn(grid('month-grid'))).withContext('焦點在月份格').toBeTrue();
  });

  it('選月份 → 換成日期格，焦點在日期格', async () => {
    await setup({ mode: 'day', minYear: 100, maxYear: 115, initYear: 110, initMonth: 5 });
    cellButton(grid('month-grid')!, '3 月').click();
    await waitFrames(4);

    expect(focusIn(grid('day-grid'))).withContext('焦點在日期格').toBeTrue();
  });

  it('日期格按「返回月份」→ 焦點回到月份格', async () => {
    await setup({ mode: 'day', minYear: 100, maxYear: 115, initYear: 110, initMonth: 5 });
    cellButton(grid('month-grid')!, '3 月').click();
    await waitFrames(4);
    expect(focusIn(grid('day-grid'))).withContext('前提：在日期格').toBeTrue();

    (el.querySelector('button[aria-label="返回月份"]') as HTMLButtonElement).click();
    await waitFrames(4);

    expect(focusIn(grid('month-grid'))).withContext('焦點在月份格').toBeTrue();
  });

  /**
   * 面板拿掉時，還在等的聚焦要取消，不去碰已拿掉的面板。
   * rAF 裡丟的錯由 Jasmine 的全域錯誤處理接住、讓這條失敗；另外直接確認聚焦沒有執行
   */
  it('換格子後兩幀內面板就被拿掉：還在等的聚焦取消、不報錯', async () => {
    await setup({ mode: 'day', minYear: 100, maxYear: 115, initYear: 110, initMonth: 5 });
    const focusGrid = spyOn(fixture.componentInstance as unknown as { focusCurrentGrid: () => void }, 'focusCurrentGrid')
      .and.callThrough();
    (el.querySelector('.dp-panel__year-toggle') as HTMLButtonElement).click();
    cleanup();
    cleanup = () => {};
    expect(el.isConnected).withContext('前提：面板已拿掉').toBeFalse();
    await waitFrames(4);
    expect(focusGrid).withContext('面板拿掉後不再聚焦').not.toHaveBeenCalled();
  });
});
