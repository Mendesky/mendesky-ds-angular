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

  /**
   * 水平線放在一般區塊（300px 寬）裡；垂直線放在 120px 高、會把子元素拉高的 flex 列裡，
   * 才量得出「外層再高也不拉長」。
   */
  function render(inputs: Partial<Pick<DividerComponent, 'display' | 'propClass' | 'showLabel' | 'labelText'>> = {}) {
    const fixture = TestBed.createComponent(DividerComponent);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    const wrap = document.createElement('div');
    wrap.className = 'divider-test-host';
    wrap.style.cssText = inputs.display === 'Column'
      ? 'display: flex; align-items: stretch; height: 120px;'
      : 'display: block; width: 300px;';
    wrap.appendChild(fixture.nativeElement);
    document.body.appendChild(wrap);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const line = (host: HTMLElement) => host.querySelector('.divider__line') as HTMLElement;
  const box = (host: HTMLElement) => host.querySelector('.divider') as HTMLElement;

  it('預設是水平線：1px 高、橫跨外層的 300px、上下各留 2px', () => {
    const host = render();
    expect(line(host).getBoundingClientRect().height).toBe(1);
    expect(line(host).getBoundingClientRect().width).toBe(300);
    expect(getComputedStyle(box(host)).paddingTop).toBe('2px');
    expect(getComputedStyle(box(host)).paddingBottom).toBe('2px');
  });

  it('線的顏色：White 白、Grey20（預設）、Grey30、Grey40 一個比一個深', () => {
    const bg = (propClass?: DividerComponent['propClass']) =>
      getComputedStyle(line(render(propClass ? { propClass } : {}))).backgroundColor;
    expect(bg('White')).toBe('rgb(255, 255, 255)');
    expect(bg()).toBe('rgb(231, 231, 231)');
    expect(bg('Grey30')).toBe('rgb(211, 211, 211)');
    expect(bg('Grey40')).toBe('rgb(190, 190, 190)');
  });

  it('水平線打開 showLabel → 白底圓角的標籤疊在線的正中間，上下留白 6px，線從兩側露出來', () => {
    const host = render({ showLabel: true, labelText: '或' });
    const badge = host.querySelector('.divider__badge') as HTMLElement;
    expect(badge.textContent!.trim()).toBe('或');
    expect(getComputedStyle(badge).backgroundColor).toBe('rgb(255, 255, 255)');
    expect(getComputedStyle(badge).borderTopLeftRadius).toBe('4px');
    expect(getComputedStyle(box(host)).paddingTop).toBe('6px');
    const b = badge.getBoundingClientRect();
    const l = line(host).getBoundingClientRect();
    expect(l.width).toBe(300);
    expect(l.left).toBeLessThan(b.left);
    expect(l.right).toBeGreaterThan(b.right);
    expect(l.top).toBeGreaterThan(b.top);
    expect(l.bottom).toBeLessThan(b.bottom);
    expect(Math.abs((b.left + b.right) / 2 - 150)).toBeLessThan(1);
    // 疊在線上面的是標籤：標籤正中央那一點拿到的是標籤，不是線
    const hit = document.elementFromPoint((b.left + b.right) / 2, (l.top + l.bottom) / 2);
    expect(badge.contains(hit)).toBeTrue();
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

  it('垂直線：整塊 4px 寬、40px 高，線本身 36px；外層 120px 高也不拉長', () => {
    const host = render({ display: 'Column' });
    const r = box(host).getBoundingClientRect();
    expect([r.width, r.height]).toEqual([4, 40]);
    expect(line(host).getBoundingClientRect().height).toBe(36);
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
