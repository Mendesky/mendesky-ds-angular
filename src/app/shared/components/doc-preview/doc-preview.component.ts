import {
  ChangeDetectorRef, Component, Input, Output, EventEmitter,
  OnInit, AfterViewInit, OnDestroy, HostListener, NgZone, signal, computed, inject, ElementRef,
 ChangeDetectionStrategy, } from '@angular/core';
import { CommonModule } from '@angular/common';
import { A11yModule } from '@angular/cdk/a11y';
import { IconComponent } from '../icon/icon.component';
import { IconBtnComponent } from '../icon-btn/icon-btn.component';
import { ModalStackService } from '../../../core/services/modal-stack.service';
import { FOCUS_HOLDER_ATTR, focusReturnTarget } from '../../services/focus-holder';
import { injectOverlayLeave } from '../../services/overlay-leave';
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

/** 焦點沒有落在任何元件上：焦點所在的元素被拿掉或停用之後，瀏覽器會把焦點放回 body */
function focusIsNowhere(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || active === document.documentElement || active.matches(':disabled');
}

/** 在 window 的捕獲階段聽 Esc，比底下的視窗先收到。swallow 回傳 true 就吃掉這一下；回傳的函式用來停止 */
function interceptEscape(swallow: (event: KeyboardEvent) => boolean): () => void {
  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !swallow(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  window.addEventListener('keydown', onKeydown, true);
  return () => window.removeEventListener('keydown', onKeydown, true);
}

/** 用 Esc 關掉之後按住不放：連發不往外傳，不然底下的視窗會跟著關。放開、再按一次、或視窗失去焦點時停止 */
function swallowEscapeRepeats(): void {
  const stopIntercept = interceptEscape((event) => {
    if (!event.repeat) stop();
    return event.repeat;
  });
  const onKeyup = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') stop();
  };
  const stop = (): void => {
    stopIntercept();
    window.removeEventListener('keyup', onKeyup, true);
    window.removeEventListener('blur', stop);
  };
  window.addEventListener('keyup', onKeyup, true);
  window.addEventListener('blur', stop);
}

@Component({
  selector: 'app-doc-preview',
  standalone: true,
  imports: [CommonModule, A11yModule, IconComponent, IconBtnComponent],
  templateUrl: './doc-preview.component.html',
  styleUrls: ['./doc-preview.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { [FOCUS_HOLDER_ATTR]: '' },
})
export class DocPreviewComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input({ required: true }) docs: DocPreviewItem[] = [];
  @Input() startIndex = 0;
  /** 按 Esc 或點背景時當場發出。父層收到後把元件移除，淡出由元件自己播完 */
  @Output() closed = new EventEmitter<void>();

  private el = inject(ElementRef);
  private modalStack = inject(ModalStackService);
  private readonly zone = inject(NgZone);
  /** 播淡出；使用端沒把 REMOVE_STYLES_ON_COMPONENT_DESTROY 設成 false 時是 null，直接移除（見 services/overlay-leave.ts） */
  private readonly playLeave = injectOverlayLeave();
  private readonly cdr = inject(ChangeDetectorRef);
  /** 打開前焦點在哪，關閉後還給它 */
  private opener: Element | null = null;
  /** 捲到哪裡：元素從頁面拿掉時會歸零，淡出前要補回去 */
  private scrollTop = 0;
  private readonly modalId = `doc-preview-${Math.random().toString(36).slice(2)}`;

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
    const viewport = this.part('.doc-preview-viewport');
    this.zone.runOutsideAngular(() =>
      viewport?.addEventListener('scroll', () => { if (viewport.isConnected) this.scrollTop = viewport.scrollTop; }, { passive: true }));
    this.takeFocus();
  }

  ngOnDestroy(): void {
    this.modalStack.unregister(this.modalId);
    const heldFocus = focusIsNowhere() || (this.el.nativeElement as HTMLElement).contains(document.activeElement);
    this.leave();
    if (heldFocus) this.returnFocus();
    this.cancelPendingRenders();
    if (document.body.contains(this.el.nativeElement)) {
      document.body.removeChild(this.el.nativeElement);
    }
    this.pdfCache.forEach(doc => doc.destroy());
    this.pdfCache.clear();
  }

  private part(selector: string): HTMLElement | null {
    return (this.el.nativeElement as HTMLElement).querySelector<HTMLElement>(selector);
  }

  /**
   * 打開後把焦點移進來，不然 Tab 只會在底下的視窗裡繞。放在內容區、不放在按鈕上：
   * 用 Enter 打開時手還按著，焦點落在「下載文件」上，連發的 Enter 會直接觸發下載。
   * 等這一輪畫面更新完（microtask）再移：更新途中移焦點，底下欄位的 blur 會在更新途中改狀態；
   * 同一輪關掉的選單也先把焦點還給它的觸發鈕，關閉後才回得去。
   */
  private takeFocus(): void {
    const before = document.activeElement;
    queueMicrotask(() => {
      const viewport = this.part('.doc-preview-viewport');
      if (!viewport?.isConnected || !this.modalStack.isTopmost(this.modalId)) return;
      this.opener = focusIsNowhere() ? before : document.activeElement;
      viewport.focus({ preventScroll: true });
    });
  }

  /** 焦點還給打開它的元件，不等淡出播完。那個元件已經不在頁面上、或別的視窗已經接走焦點時不動 */
  private returnFocus(): void {
    const { opener } = this;
    queueMicrotask(() => {
      if (focusIsNowhere()) focusReturnTarget(this.el.nativeElement, opener)?.focus({ preventScroll: true });
    });
  }

  /**
   * 換到第一份或最後一份時，焦點所在的按鈕會停用、焦點跟著不見：移到文件內容。
   * 不移到另一顆換份鈕：按住 Enter 一路翻到底時，連發的 Enter 會接著按到它，畫面自己往回翻
   */
  private keepFocusInside(): void {
    const nav = this.part('.doc-preview-nav');
    if (!nav?.contains(document.activeElement)) return;
    this.cdr.detectChanges();
    if (focusIsNowhere()) this.part('.doc-preview-viewport')?.focus({ preventScroll: true });
  }

  /** 元件移除時把畫面留下來淡出。父層已經當它關了，所以淡出途中可以馬上打開另一份 */
  private leave(): void {
    const overlay = this.part('.doc-preview-overlay');
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!this.playLeave || !overlay || reduced) return;
    const { scrollTop } = this;
    this.playLeave(overlay, (el) => {
      const viewport = el.querySelector('.doc-preview-viewport');
      if (viewport) viewport.scrollTop = scrollTop;
    }, LEAVE_MS + 100);
    // 淡出途中再按 Esc：畫面看起來還開著，這一下不該關到底下的視窗。這段時間又打開了別的視窗，就交給那個視窗
    const below = this.modalStack.stackSize();
    this.zone.runOutsideAngular(() => {
      const stop = interceptEscape((event) => {
        if (this.modalStack.stackSize() > below) return false;
        // 這一下可能按住不放到淡出播完之後，後面的連發也要擋。按住的連發已經有人擋了，不用再掛
        if (!event.repeat) swallowEscapeRepeats();
        return true;
      });
      setTimeout(stop, LEAVE_MS);
    });
  }

  prev(): void {
    if (this.isFirst()) return;
    this.currentIndex.update(i => i - 1);
    this.triggerLoad();
    this.keepFocusInside();
  }

  next(): void {
    if (this.isLast()) return;
    this.currentIndex.update(i => i + 1);
    this.triggerLoad();
    this.keepFocusInside();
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
    const doc = this.currentDoc();
    if (!doc) return;
    const a = document.createElement('a');
    a.href = doc.url;
    a.download = doc.name;
    a.click();
  }

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('doc-preview-overlay')) {
      this.closed.emit();
    }
  }

  private onEscape(event: KeyboardEvent): void {
    // 輸入法選字中按 Esc 是取消選字；上面疊了別的視窗時由那個視窗處理（同 modal-shell）
    if (event.isComposing || event.keyCode === 229 || !this.modalStack.isTopmost(this.modalId)) return;
    // 告訴外層這一下已經用掉了，底下的視窗不要跟著關
    event.preventDefault();
    this.zone.runOutsideAngular(() => swallowEscapeRepeats());
    this.closed.emit();
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'Escape':    this.onEscape(event); break;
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
