import { Directive, EmbeddedViewRef, Input, OnChanges, OnInit, TemplateRef, ViewContainerRef, inject } from '@angular/core';

/**
 * 表格內部用：一列只在版本號變了才重算。
 * 選取一列、打開輸入框時只有一兩列會變；兩百列乘十幾欄每次全部重算，按鍵會跟不上。
 * null＝每次都重算（只看的表格、有自訂內容的表格：內容可能隨頁面的狀態變，元件看不出來）
 */
@Directive({ selector: '[dtRow]', standalone: true })
export class DataTableRowDirective implements OnInit, OnChanges {
  @Input({ required: true }) dtRow!: string | null;

  private readonly template = inject<TemplateRef<unknown>>(TemplateRef);
  private readonly container = inject(ViewContainerRef);
  private view: EmbeddedViewRef<unknown> | null = null;

  ngOnInit(): void {
    this.view = this.container.createEmbeddedView(this.template);
    this.update();
  }

  ngOnChanges(): void { if (this.view) this.update(); }

  private update(): void {
    if (this.dtRow === null) {
      this.view!.reattach();
      return;
    }
    this.view!.detach();
    this.view!.detectChanges();
  }
}
