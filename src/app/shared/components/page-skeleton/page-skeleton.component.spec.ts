import { TestBed } from '@angular/core/testing';
import { PageSkeletonComponent, PageSkeletonVariant } from './page-skeleton.component';

describe('PageSkeletonComponent', () => {
  const create = (variant?: PageSkeletonVariant, rows?: number): HTMLElement => {
    const f = TestBed.createComponent(PageSkeletonComponent);
    if (variant) f.componentRef.setInput('variant', variant);
    if (rows !== undefined) f.componentRef.setInput('rows', rows);
    f.detectChanges();
    return f.nativeElement;
  };

  it('預設是看板，跟以前一樣 5 欄各 2 張', () => {
    const el = create();
    expect(el.querySelectorAll('.pgsk-col').length).toBe(5);
    expect(el.querySelectorAll('.pgsk-card').length).toBe(10);
  });

  const COUNT: [PageSkeletonVariant, string, number][] = [
    ['table', '.pgsk-tr:not(.pgsk-tr--head)', 6], ['list', '.pgsk-li', 5], ['cards', '.pgsk-tile', 6], ['text', '.pgsk-bar', 3],
  ];
  COUNT.forEach(([variant, selector, n]) => it(`${variant}：預設 ${n}，給 rows 就照給的`, () => {
    expect(create(variant).querySelectorAll(selector).length).toBe(n);
    expect(create(variant, 2).querySelectorAll(selector).length).toBe(2);
  }));

  it('外層標 aria-busy，形狀不給報讀軟體念', () => {
    const el = create('list');
    expect(el.getAttribute('aria-busy')).toBe('true');
    expect(el.firstElementChild!.getAttribute('aria-hidden')).toBe('true');
  });
});
