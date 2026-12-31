import { Directive, ElementRef, inject } from '@angular/core';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';

const tips = new WeakMap<Element, TooltipDirective>();

/**
 * 表格內部用：從格子找到它的提示。
 * 不用 ViewChildren：只要有一格多了或少了提示，Angular 就要把每一格掃一遍，兩百列時每次按鍵多好幾十毫秒
 */
@Directive({ selector: '[dtTip]', standalone: true })
export class DataTableTipDirective {
  constructor() { tips.set(inject<ElementRef<Element>>(ElementRef).nativeElement, inject(TooltipDirective)); }
}

/** 這一格的提示；不能改的原因優先，再來才是被截斷的全文 */
export function tipOf(cell: Element | null | undefined): TooltipDirective | undefined {
  const el = cell?.querySelector('.dt-tip') ?? cell?.querySelector('[dtTip]');
  return el ? tips.get(el) : undefined;
}
