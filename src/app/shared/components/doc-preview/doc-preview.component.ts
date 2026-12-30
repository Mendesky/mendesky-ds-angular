import {
  Component, Input, Output, EventEmitter,
  OnInit, AfterViewInit, OnDestroy, HostListener, signal, computed, inject, ElementRef,
 ChangeDetectionStrategy, } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IconComponent } from '../icon/icon.component';
import { IconBtnComponent } from '../icon-btn/icon-btn.component';
import { ModalStackService } from '../../../core/services/modal-stack.service';
import * as pdfjsLib from 'pdfjs-dist';
import { loadPdfDocument } from '@mendesky/ds';

// Promise.try polyfill for pdfjs-dist v5 (TC39 Stage 2, not yet in all browsers)
if (!(Promise as unknown as Record<string, unknown>)['try']) {
  (Promise as unknown as Record<string, unknown>)['try'] = function <T>(fn: () => T) {
    return new Promise<T>(resolve => resolve(fn()));
  };
}

pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/pdf.worker.min.js';

export interface DocPreviewItem {
  name: string;
  url: string;
  mimeType?: string;
}

/** 淡出的時長，要跟 doc-preview.component.scss 的 $leave 一致 */
const LEAVE_MS = 300;

@Component({
  selector: 'app-doc-preview',
  standalone: true,
  imports: [CommonModule, IconComponent, IconBtnComponent],
  templateUrl: './doc-preview.component.html',
  styleUrls: ['./doc-preview.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocPreviewComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input({ required: true }) docs: DocPreviewItem[] = [];
  @Input() startIndex = 0;
  /** 淡出播完才發出，只發一次；父層收到後把元件移除。系統開了「減少動態」時不播淡出，立刻發出 */
  @Output() closed = new EventEmitter<void>();

  private el = inject(ElementRef);
  private modalStack = inject(ModalStackService);
  private readonly modalId = `doc-preview-${Math.random().toString(36).slice(2)}`;

  /** 淡出中：畫面還在，但 Esc、點背景、左右鍵、切換和下載都不作用 */
  protected readonly isLeaving = signal(false);
  private leaveTimer: ReturnType<typeof setTimeout> | null = null;

  currentIndex = signal(0);
  isLoading = signal(false);
  renderError = signal(false);
  // null = 待 render（顯示 skeleton），'' = 失敗（顯示 error card），非空字串 = 圖片 data URL
  imageBase64s = signal<(string | null)[]>([]);

  currentDoc = computed(() => this.docs[this.currentIndex()]);
  isSingle = computed(() => this.docs.length <= 1);
  isFirst = computed(() => this.currentIndex() === 0);
  isLast = computed(() => this.currentIndex() === this.docs.length - 1);

  isPdf = computed(() => {
    const doc = this.currentDoc();
    if (!doc) return false;
    if (doc.mimeType) return doc.mimeType === 'application/pdf';
    return doc.name.toLowerCase().endsWith('.pdf');
  });

  private static readonly BATCH_SIZE = 10;
  private pdfCache = new Map<string, pdfjsLib.PDFDocumentProxy>();
  private currentRenderUrl: string | null = null;
  private currentRenderTasks: pdfjsLib.RenderTask[] = [];

  ngOnInit(): void {
    this.modalStack.register(this.modalId);
    const clamped = Math.max(0, Math.min(this.startIndex, this.docs.length - 1));
    this.currentIndex.set(clamped);
    this.triggerLoad();
  }

  ngAfterViewInit(): void {
    document.body.appendChild(this.el.nativeElement);
  }

  ngOnDestroy(): void {
    // 淡出途中被父層移除：不再發出 closed
    if (this.leaveTimer) clearTimeout(this.leaveTimer);
    this.modalStack.unregister(this.modalId);
    this.cancelPendingRenders();
    if (document.body.contains(this.el.nativeElement)) {
      document.body.removeChild(this.el.nativeElement);
    }
    this.pdfCache.forEach(doc => doc.destroy());
    this.pdfCache.clear();
  }

  prev(): void {
    if (this.isLeaving() || this.isFirst()) return;
    this.currentIndex.update(i => i - 1);
    this.triggerLoad();
  }

  next(): void {
    if (this.isLeaving() || this.isLast()) return;
    this.currentIndex.update(i => i + 1);
    this.triggerLoad();
  }

  private triggerLoad(): void {
    if (!this.isPdf()) {
      this.imageBase64s.set([]);
      this.currentRenderUrl = null;
      this.cancelPendingRenders();
      return;
    }
    const doc = this.currentDoc();
    if (!doc) return;
    void this.loadPdfImages(doc.url);
  }

  download(): void {
    if (this.isLeaving()) return;
    const doc = this.currentDoc();
    if (!doc) return;
    const a = document.createElement('a');
    a.href = doc.url;
    a.download = doc.name;
    a.click();
  }

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('doc-preview-overlay')) {
      this.close();
    }
  }

  /**
   * 先淡出，播完才發出 closed。
   * 淡出途中不從 ModalStack 移除：這段時間再按一次 Esc，底下的視窗不是最上層，不會跟著關。元件銷毀時才移除。
   */
  private close(): void {
    if (this.isLeaving()) return;
    this.isLeaving.set(true);
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.closed.emit();
      return;
    }
    this.leaveTimer = setTimeout(() => {
      this.leaveTimer = null;
      this.closed.emit();
    }, LEAVE_MS);
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'Escape':    this.close(); break;
      case 'ArrowLeft': this.prev(); break;
      case 'ArrowRight': this.next(); break;
    }
  }

  private async loadPdfImages(url: string): Promise<void> {
    // 切換文件時立刻中止前一份正在跑的 renderTask，釋放 pdfjs worker
    this.cancelPendingRenders();

    this.currentRenderUrl = url;
    this.isLoading.set(true);
    this.renderError.set(false);
    this.imageBase64s.set([]);

    try {
      let pdfDoc = this.pdfCache.get(url);
      if (!pdfDoc) {
        const response = await fetch(url);
        const buffer = await response.arrayBuffer();
        pdfDoc = await loadPdfDocument(buffer);
        this.pdfCache.set(url, pdfDoc);
      }

      if (this.currentRenderUrl !== url) return;

      const total = pdfDoc.numPages;
      // null = 尚未 render（template 顯示 per-page skeleton），'' = 失敗，string = 圖片
      this.imageBase64s.set(new Array(total).fill(null));
      // 取得 numPages 後全域 isLoading 關掉，改由 per-page skeleton 主導
      this.isLoading.set(false);

      const BATCH = DocPreviewComponent.BATCH_SIZE;
      for (let start = 0; start < total; start += BATCH) {
        if (this.currentRenderUrl !== url) return;

        const pageNums = Array.from(
          { length: Math.min(BATCH, total - start) },
          (_, i) => start + i + 1,
        );
        const batchImages = await Promise.all(
          pageNums.map(pageNum => this.renderPage(pdfDoc!, pageNum, url)),
        );

        if (this.currentRenderUrl !== url) return;

        this.imageBase64s.update(prev => {
          const next = [...prev];
          pageNums.forEach((pageNum, i) => { next[pageNum - 1] = batchImages[i]; });
          return next;
        });
      }
    } catch {
      if (this.currentRenderUrl === url) this.renderError.set(true);
    } finally {
      if (this.currentRenderUrl === url) this.isLoading.set(false);
    }
  }

  private cancelPendingRenders(): void {
    this.currentRenderTasks.forEach(task => {
      try { task.cancel(); } catch { /* pdfjs 可能丟例外，吞掉 */ }
    });
    this.currentRenderTasks = [];
  }

  private async renderPage(
    pdfDoc: pdfjsLib.PDFDocumentProxy,
    pageNum: number,
    expectedUrl: string,
  ): Promise<string> {
    if (this.currentRenderUrl !== expectedUrl) return '';
    try {
      const page = await pdfDoc.getPage(pageNum);
      if (this.currentRenderUrl !== expectedUrl) return '';

      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d')!;

      // pdfjs v5 render promise can hang forever on certain XObject structures
      const renderTask = page.render({ canvasContext: ctx, viewport });
      this.currentRenderTasks.push(renderTask);
      const timeoutId = setTimeout(() => renderTask.cancel(), 15000);
      try {
        await renderTask.promise;
      } finally {
        clearTimeout(timeoutId);
        this.currentRenderTasks = this.currentRenderTasks.filter(t => t !== renderTask);
      }
      return canvas.toDataURL('image/jpeg');
    } catch {
      return '';
    }
  }
}
