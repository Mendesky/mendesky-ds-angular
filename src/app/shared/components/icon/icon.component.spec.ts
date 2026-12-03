import { TestBed } from '@angular/core/testing';
import { IconComponent } from './icon.component';

/**
 * 聚焦「未知 icon name 不再靜默失效」的防呆行為（2026-07-22 加入 dev warning 根本解）。
 * 三態：已知 name 不誤報 / 未知 name 必 warn / 空 name（初始化）不誤報。
 */
describe('IconComponent — 未知 name dev warning', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IconComponent],
    }).compileComponents();
  });

  function makeComponent(name: string): IconComponent {
    const fixture = TestBed.createComponent(IconComponent);
    fixture.componentInstance.name = name;
    fixture.componentInstance.ngOnChanges();
    return fixture.componentInstance;
  }

  it('已知 name（Close）：不應 console.warn', () => {
    const warn = spyOn(console, 'warn');
    makeComponent('Close');
    expect(warn).not.toHaveBeenCalled();
  });

  it('未知 name（Info，正是本次誤用值）：應 console.warn 一次且訊息含該 name', () => {
    const warn = spyOn(console, 'warn');
    makeComponent('Info');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.calls.mostRecent().args[0]).toContain('Info');
  });

  it('空 name（初始化未賦值）：不應誤報 warn', () => {
    const warn = spyOn(console, 'warn');
    makeComponent('');
    expect(warn).not.toHaveBeenCalled();
  });
});

/**
 * 本體規格 icon.ts 的「部位」「狀態」「無障礙」寫明的行為：
 * 預設 24px、找不到圖形時不畫但仍佔 size 的空位、svg 固定 aria-hidden、顏色跟著外層文字色。
 */
describe('IconComponent — 規格寫明的畫面與報讀', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [IconComponent] }).compileComponents();
  });

  function render(name: string, size?: IconComponent['size']) {
    const fixture = TestBed.createComponent(IconComponent);
    fixture.componentRef.setInput('name', name);
    if (size) fixture.componentRef.setInput('size', size);
    fixture.nativeElement.style.color = 'rgb(58, 156, 205)';
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => document.body.querySelectorAll('app-icon').forEach((el) => el.remove()));

  it('沒給 size → 24 × 24 px', () => {
    const host = render('Close');
    const rect = host.getBoundingClientRect();
    expect([rect.width, rect.height]).toEqual([24, 24]);
  });

  it('找不到圖形 → svg 裡什麼都沒畫，但仍佔 size 的空位', () => {
    spyOn(console, 'warn');
    const host = render('NoSuchIcon', '16');
    expect(host.querySelector('svg')!.childElementCount).toBe(0);
    const rect = host.getBoundingClientRect();
    expect([rect.width, rect.height]).toEqual([16, 16]);
  });

  it('svg 固定 aria-hidden="true"', () => {
    const host = render('Close');
    expect(host.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('圖形的線條顏色等於外層的文字色', () => {
    const host = render('Close');
    const drawn = host.querySelector('svg [stroke], svg [fill]:not([fill="none"])') as SVGElement;
    const style = getComputedStyle(drawn);
    const painted = drawn.getAttribute('stroke') ? style.stroke : style.fill;
    expect(painted).toBe('rgb(58, 156, 205)');
  });
});
