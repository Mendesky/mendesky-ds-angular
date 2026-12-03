import { TestBed } from '@angular/core/testing';
import { DividerComponent } from './divider.component';

/**
 * 本體規格 divider.ts 的「部位」「狀態」「無障礙」「不要這樣做」寫明的行為。
 */
describe('DividerComponent — 規格寫明的畫面與報讀', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DividerComponent] }).compileComponents();
  });

  afterEach(() => document.body.querySelectorAll('.divider-test-host').forEach((el) => el.remove()));

  function render(inputs: Partial<Pick<DividerComponent, 'display' | 'propClass' | 'showLabel' | 'labelText'>> = {}) {
    const fixture = TestBed.createComponent(DividerComponent);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    const wrap = document.createElement('div');
    wrap.className = 'divider-test-host';
    wrap.style.cssText = 'width: 300px; display: flex; align-items: stretch; height: 120px;';
    wrap.appendChild(fixture.nativeElement);
    document.body.appendChild(wrap);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const line = (host: HTMLElement) => host.querySelector('.divider__line') as HTMLElement;

  it('預設是水平線：1px 高、橫跨整個寬度、上下各留 2px', () => {
    const host = render();
    const box = host.querySelector('.divider') as HTMLElement;
    expect(line(host).getBoundingClientRect().height).toBe(1);
    expect(line(host).getBoundingClientRect().width).toBe(box.getBoundingClientRect().width);
    expect(getComputedStyle(box).paddingTop).toBe('2px');
    expect(getComputedStyle(box).paddingBottom).toBe('2px');
  });

  it('線的顏色：White 白、Grey20（預設）、Grey30、Grey40 一個比一個深', () => {
    const bg = (propClass?: DividerComponent['propClass']) =>
      getComputedStyle(line(render(propClass ? { propClass } : {}))).backgroundColor;
    expect(bg('White')).toBe('rgb(255, 255, 255)');
    expect(bg()).toBe('rgb(231, 231, 231)');
    expect(bg('Grey30')).toBe('rgb(211, 211, 211)');
    expect(bg('Grey40')).toBe('rgb(190, 190, 190)');
  });

  it('水平線打開 showLabel → 標籤出現、上下留白 6px、線疊在標籤後面', () => {
    const host = render({ showLabel: true, labelText: '或' });
    const badge = host.querySelector('.divider__badge') as HTMLElement;
    expect(badge.textContent!.trim()).toBe('或');
    expect(getComputedStyle(host.querySelector('.divider') as HTMLElement).paddingTop).toBe('6px');
    expect(getComputedStyle(line(host)).position).toBe('absolute');
    expect(Number(getComputedStyle(badge).zIndex)).toBeGreaterThan(0);
  });

  it('標籤的框線：Grey30、Grey40 跟著線變深，其他維持 #e7e7e7', () => {
    const border = (propClass: DividerComponent['propClass']) =>
      getComputedStyle(render({ showLabel: true, labelText: '或', propClass }).querySelector('.divider__badge') as HTMLElement).borderTopColor;
    expect(border('White')).toBe('rgb(231, 231, 231)');
    expect(border('Grey20')).toBe('rgb(231, 231, 231)');
    expect(border('Grey30')).toBe('rgb(211, 211, 211)');
    expect(border('Grey40')).toBe('rgb(190, 190, 190)');
  });

  it('打開 showLabel 但沒給 labelText → 顯示預設的「上滑顯示更多」', () => {
    const host = render({ showLabel: true });
    expect(host.querySelector('.divider__badge')!.textContent!.trim()).toBe('上滑顯示更多');
  });

  it('垂直線：固定 4px 寬、40px 高，外層再高也不拉長', () => {
    const host = render({ display: 'Column' });
    const rect = (host.querySelector('.divider') as HTMLElement).getBoundingClientRect();
    expect([rect.width, rect.height]).toEqual([4, 40]);
  });

  it('垂直線打開 showLabel → 不顯示標籤', () => {
    const host = render({ display: 'Column', showLabel: true, labelText: '或' });
    expect(host.querySelector('.divider__badge')).toBeNull();
  });

  it('水平、垂直都沒有 role="separator"，也沒有任何 role', () => {
    for (const host of [render({ showLabel: true, labelText: '或' }), render({ display: 'Column' })]) {
      expect(host.querySelector('[role]')).toBeNull();
      expect(host.getAttribute('role')).toBeNull();
    }
  });
});
