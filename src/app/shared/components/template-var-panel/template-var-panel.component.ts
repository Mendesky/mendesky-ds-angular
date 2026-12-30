import {
  Component, Input, Output, EventEmitter,
  ElementRef, ViewChild, OnDestroy, OnChanges, SimpleChanges,
  inject, ChangeDetectorRef, NgZone,
 ChangeDetectionStrategy, } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';
import { TooltipsComponent } from '../tooltips/tooltips.component';
import { SelectComponent, SelectOption } from '../select/select.component';
import { TemplateVarDef, TemplateVarContext } from '@mendesky/ds';
import { TEMPLATE_VAR_GROUPS, TEMPLATE_VAR_CONTEXT_TEXT } from './template-var-panel.tokens';
import { injectOverlayLeave } from '../../services/overlay-leave';
import { injectRunAfterRender } from '../../services/run-after-render';
import { isImeKey } from '../../services/ime-key';

/**
 * 面板關閉的原因：
 * - `outside`：點面板外，或使用端呼叫 `close()`
 * - `chipClick`：插入變數（點變數或 `%%` 模式按 Enter）
 * - `esc`：按 Esc
 * - `anchorGone`：觸發點不見了（ⓘ 按鈕被拿掉、`%%` 游標量不到或被捲出可視範圍）
 * - `toggle`：再點一次 ⓘ
 * - `destroy`：元件銷毀（不送 `closed`）
 */
export type TemplateVarPanelCloseReason = 'outside' | 'chipClick' | 'esc' | 'anchorGone' | 'destroy' | 'toggle';
type CloseReason = TemplateVarPanelCloseReason;

/** `closed` 事件的內容 */
export interface TemplateVarPanelClosed {
  reason: TemplateVarPanelCloseReason;
  /**
   * 關閉當下焦點在面板裡（例如在情境下拉）。面板一拿掉焦點就掉到頁面最外層，
   * `%%` 模式的使用端可據此把焦點還給編輯器
   */
  focusInPanel: boolean;
}

/**
 * `%%` 面板的錨點：面板每次重新定位（捲動、縮放、內容改變）都呼叫 `rect()` 重新量游標，所以捲動時會跟著游標走。
 * 只傳一個 DOMRect 的話，面板只在使用端再呼叫 `updateInline` 時才移動（捲動不跟）。
 */
export interface TemplateVarInlineAnchor {
  /** 游標目前的螢幕矩形（`getBoundingClientRect` 的座標）。量不到（觸發文字被刪、編輯器被拿掉）回 null，面板會關閉。 */
  rect(): DOMRect | null;
  /**
   * 游標所在的編輯區元素。面板從它往外找會裁切內容的容器（例如可捲動的視窗內容區），
   * 游標整個被捲出這些容器或畫面時關閉面板。不給就只看畫面。
   */
  container?: Element | null;
}

@Component({
  selector: 'app-template-var-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent, TooltipsComponent, SelectComponent],
  templateUrl: './template-var-panel.component.html',
  styleUrls: ['./template-var-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateVarPanelComponent implements OnDestroy, OnChanges {
  @Input() varDefs: TemplateVarDef[] = [];
  @Input() variables: Record<string, string> = {};
  @Input() headerText = '藍色文字為可套用的範本變數，點擊插入至游標位置。';
  @Output() insert = new EventEmitter<string>();
  /** 面板關閉時送出（元件銷毀時不送） */
  @Output() closed = new EventEmitter<TemplateVarPanelClosed>();

  /** 兩層選擇的 contexts（空 = 不顯示下拉）；只有一個 context 時只顯示第二層 */
  @Input() contexts: TemplateVarContext[] = [];
  /** 預設選取的 context id（由 host 依使用點語意算好） */
  @Input() defaultContextId?: string;
  /** 預設選取的 option id */
  @Input() defaultOptionId?: string;
  /** 使用者切換 context / option 時 emit；host 據此重算 varDefs / variables */
  @Output() contextChange = new EventEmitter<{ contextId: string; optionId: string }>();

  /** 兩層選擇器的文字（使用端以 TEMPLATE_VAR_CONTEXT_TEXT 提供） */
  readonly contextText = inject(TEMPLATE_VAR_CONTEXT_TEXT);
  private readonly groups = inject(TEMPLATE_VAR_GROUPS);

  /** 目前選取的 context id */
  selectedContextId?: string;
  /** 目前選取的 option id */
  selectedOptionId?: string;

  get contextOptions(): SelectOption[] {
    return this.contexts.map((c) => ({ value: c.id, label: c.label }));
  }

  get optionOptions(): SelectOption[] {
    const ctx = this.contexts.find((c) => c.id === this.selectedContextId);
    return (ctx?.options ?? []).map((o) => ({ value: o.id, label: o.label }));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['contexts'] || changes['defaultContextId'] || changes['defaultOptionId']) {
      this._initSelection();
    }
  }

  /** 依 default 初始化下拉選取（不 emit：host 已為 default context 準備好 varDefs/variables） */
  private _initSelection(): void {
    if (!this.contexts.length) {
      this.selectedContextId = undefined;
      this.selectedOptionId = undefined;
      return;
    }
    const contextId = this.contexts.find((c) => c.id === this.defaultContextId)?.id
      ?? this.contexts[0].id;
    this.selectedContextId = contextId;
    const options = this.contexts.find((c) => c.id === contextId)?.options ?? [];
    this.selectedOptionId = options.some((o) => o.id === this.defaultOptionId)
      ? this.defaultOptionId
      : options[0]?.id;
  }

  /** 切 context → option 自動落該 context 第一個 → emit */
  onContextChange(contextId: string): void {
    this.selectedContextId = contextId;
    const options = this.contexts.find((c) => c.id === contextId)?.options ?? [];
    this.selectedOptionId = options[0]?.id;
    this._emitContext();
  }

  /** 切 option → emit */
  onOptionChange(optionId: string): void {
    this.selectedOptionId = optionId;
    this._emitContext();
  }

  private _emitContext(): void {
    if (this.selectedContextId && this.selectedOptionId) {
      this.contextChange.emit({ contextId: this.selectedContextId, optionId: this.selectedOptionId });
    }
    this._scheduleUpdate(); // 清單高度可能變 → 重新定位 portal 面板
  }

  @ViewChild('trigger') triggerRef!: ElementRef<HTMLButtonElement>;
  @ViewChild('panel')   panelRef?: ElementRef<HTMLElement>;

  private elRef = inject(ElementRef);
  private cdr   = inject(ChangeDetectorRef);
  private zone  = inject(NgZone);
  /**
   * 等這次狀態改變畫到畫面上之後再執行：面板在 @if 裡，打開或篩選後要等畫面更新才量得到、拿得到。
   * 使用端開了合併檢查時畫面在下一幀才更新，單層 rAF 比它早跑（見 services/run-after-render.ts）
   */
  private readonly afterRender = injectRunAfterRender();
  /**
   * 播縮回動畫；使用端沒把 REMOVE_STYLES_ON_COMPONENT_DESTROY 設成 false 時是 null，直接收起（見 services/overlay-leave.ts）。
   * 一般關閉時這個元件還在，但面板裡的下拉選單會跟著 @if 銷毀，編輯器也可能在 100ms 內被整個拿掉，樣式一樣會不見，
   * 所以跟其他四個彈出元件一樣看設定
   */
  private readonly _playLeave = injectOverlayLeave();

  showPanel = false;
  searchQuery = '';
  hoveredVarKey: string | null = null;
  chipTooltipPos: { bottom: number; left: number } = { bottom: 0, left: 0 };

  /** inline autocomplete 模式（`%%` 觸發）：隱藏搜尋框/header、query 由 host 餵、支援 ↑↓Enter；ⓘ 模式為 false */
  inline = false;
  /** inline 模式查詢字（取代 searchQuery） */
  query = '';
  /** inline 模式目前高亮的 flat index（-1 = 無） */
  activeIndex = -1;

  private _panelEl: HTMLElement | null = null;
  private _anchorEl: HTMLElement | null = null;
  /** inline 模式的游標錨點（取代按鈕 _anchorEl 定位）；使用端只給 DOMRect 時包成固定值 */
  private _anchor: TemplateVarInlineAnchor | null = null;
  /** 錨點會重新量（使用端給的是 TemplateVarInlineAnchor）：才判斷游標有沒有被捲出可視範圍 */
  private _anchorLive = false;
  /** 內容改變後、等畫面更新再重新定位的排程（取消函式） */
  private _cancelUpdate: (() => void) | null = null;
  /** 捲動、縮放後同一幀重新定位的 requestAnimationFrame */
  private _syncFrame: number | null = null;

  // ── Bound handlers (stable references for addEventListener / removeEventListener) ──
  private readonly _onDocMousedown = (e: MouseEvent) => {
    if (!this.showPanel) return;
    const target = e.target as Node;
    if (this._panelEl?.contains(target))  return; // click inside panel
    if (this._anchorEl?.contains(target)) return; // click on trigger (toggle handles it)
    // 兩層 context 下拉（app-select）的選項清單 portal 到 body、是本面板的兄弟節點，
    // 點選項不算「點面板外」——否則選 option 就會誤關整個變數面板（閃退）。
    if (target instanceof Element && target.closest('app-select-panel')) return;
    this.closePanel('outside');
  };

  private readonly _onKeydown = (e: KeyboardEvent) => {
    // 用輸入法選字時按 Esc 是取消選字：不關面板，也不往外傳（外層對話框不跟著關）。有的瀏覽器選字時 key 是 "Process"，看 code
    const composing = isImeKey(e);
    if (!this.showPanel || (e.key !== 'Escape' && !(composing && e.code === 'Escape'))) return;
    if (this.inline) {
      // %% 模式焦點在編輯器時，鍵盤由使用端路由；焦點在面板裡（情境下拉）時才由面板關。
      // 下拉的選項清單開著時，Esc 先給下拉收起
      if (!this._focusInPanel()) return;
      // 收起動畫中的清單（.ds-overlay-leaving）已經關了，不算開著
      if (document.querySelector('app-select-panel:not(.ds-overlay-leaving)')) {
        // 這次 Esc 給下拉收起清單；下拉收起後會讓自己失焦，焦點掉到 body。先記下來，
        // 下一次 Esc 才認得出「焦點還算在面板裡」（不靠 focusout：視窗沒有焦點時瀏覽器不發焦點事件）
        if (!composing) this._focusDroppedFromPanel = true;
        return;
      }
    }
    e.stopPropagation();
    if (!composing) this.closePanel('esc');
  };

  private readonly _onScroll = (e: Event) => {
    // 面板自己的清單捲動不會移動游標，不用重新定位
    if (e.target instanceof Node && this._panelEl?.contains(e.target)) return;
    this._schedulePositionSync();
  };
  private readonly _onResize = () => this._schedulePositionSync();

  // ── Computed ──
  /** 去除 HTML/markdown 標記取純文字，供搜尋比對 resolved value（避免誤命中 < > * 等標記字元）。 */
  private plainValue(key: string): string {
    return (this.variables[key] ?? '')
      .replace(/<[^>]*>/g, ' ')   // strip HTML tags
      .replace(/[*_`#>~]/g, '')   // strip 常見 markdown 標記
      .toLowerCase();
  }

  get varGroups(): { group: string; label: string; defs: TemplateVarDef[] }[] {
    const q = (this.inline ? this.query : this.searchQuery).trim().toLowerCase();
    const filtered = q
      ? this.varDefs.filter(v =>
          v.label.toLowerCase().includes(q) ||
          v.key.toLowerCase().includes(q) ||
          this.plainValue(v.key).includes(q))
      : this.varDefs;

    const map: Record<string, TemplateVarDef[]> = {};
    for (const def of filtered) {
      if (!map[def.group]) map[def.group] = [];
      map[def.group].push(def);
    }

    // 使用端有提供分組 → 只顯示清單內的分組、照清單順序；沒提供 → 依出現順序顯示全部
    if (this.groups.length) {
      return this.groups
        .filter(g => map[g.key]?.length > 0)
        .map(g => ({ group: g.key, label: g.label, defs: map[g.key] }));
    }
    return Object.keys(map).map(g => ({ group: g, label: g, defs: map[g] }));
  }

  varSyntax(key: string): string { return `%${key}%`; }

  // ── inline autocomplete（`%%` 觸發）：命令式 API，由編輯器(host)驅動 ──
  /** 所有可見項攤平（跨分群、依渲染順序），供 activeIndex 對應 */
  get flatDefs(): TemplateVarDef[] {
    return this.varGroups.flatMap(g => g.defs);
  }

  /** 目前高亮項的 key（無則 null） */
  get activeKey(): string | null {
    const f = this.flatDefs;
    return this.activeIndex >= 0 && this.activeIndex < f.length ? f[this.activeIndex].key : null;
  }

  get isOpen(): boolean { return this.showPanel; }

  /**
   * 在游標位置開啟 inline 下拉（隱藏搜尋框/header；鍵盤由 host 路由，焦點留在編輯器）。
   * 給 TemplateVarInlineAnchor 時捲動會跟著游標走、游標被捲出可視範圍時關閉；給 DOMRect 時位置固定
   */
  openAt(anchor: DOMRect | TemplateVarInlineAnchor, query = ''): void {
    this.inline = true;
    this.query = query;
    this._setAnchor(anchor);
    this.activeIndex = -1;
    this.showPanel = true;
    this.cdr.markForCheck();

    // 面板畫出來之後才接手（搬到 body、定位、選第一項）
    this.afterRender(() => {
      const panelEl = this.panelRef?.nativeElement;
      if (!panelEl || !this.showPanel) return;
      this._panelEl  = panelEl;
      this._anchorEl = null; // inline 用 _anchor（游標）定位
      document.body.appendChild(panelEl);
      document.addEventListener('mousedown', this._onDocMousedown, { capture: true });
      // 焦點在編輯器時 ↑↓ Enter Esc 由使用端路由；這個監聽只處理焦點在面板裡（情境下拉）時的 Esc
      document.addEventListener('keydown',   this._onKeydown,   { capture: true });
      this._listenLayout();
      this._listenFocus();
      this.activeIndex = this.flatDefs.length > 0 ? 0 : -1;
      this.cdr.markForCheck();
      this._updatePosition();
    });
  }

  /** inline 模式：游標移動/打字時更新位置與查詢 */
  updateInline(anchor: DOMRect | TemplateVarInlineAnchor, query: string): void {
    if (!this.showPanel || !this.inline) return;
    this._setAnchor(anchor);
    this.setQuery(query);
  }

  private _setAnchor(anchor: DOMRect | TemplateVarInlineAnchor): void {
    // 看有沒有 rect()，不用 instanceof DOMRect：使用端可能傳形狀相同的一般物件
    if (typeof (anchor as TemplateVarInlineAnchor).rect === 'function') {
      this._anchor = anchor as TemplateVarInlineAnchor;
      this._anchorLive = true;
    } else {
      const fixed = anchor as DOMRect;
      this._anchor = { rect: () => fixed };
      this._anchorLive = false;
    }
  }

  /** 更新查詢 + 重置高亮到第一個 + 重新定位（list 高度可能變） */
  setQuery(query: string): void {
    this.query = query;
    this.activeIndex = this.flatDefs.length > 0 ? 0 : -1;
    this.cdr.markForCheck();
    this._scheduleUpdate();
  }

  /** ↑↓ 移動高亮（環繞） */
  moveActive(delta: number): void {
    const n = this.flatDefs.length;
    if (n === 0) { this.activeIndex = -1; return; }
    this.activeIndex = this.activeIndex < 0
      ? (delta > 0 ? 0 : n - 1)
      : (this.activeIndex + delta + n) % n;
    this.cdr.markForCheck();
    this._scrollActiveIntoView();
  }

  /** Enter：插入目前高亮項並關閉 */
  selectActive(): void {
    const key = this.activeKey;
    if (!key) return;
    this.insert.emit(key);
    this.closePanel('chipClick');
  }

  /** host 呼叫的關閉 */
  close(): void {
    this.closePanel('outside');
  }

  private _scrollActiveIntoView(): void {
    const el = this._panelEl?.querySelector('.tvp-chip--active') as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest' });
  }

  // ── Public interaction ──
  togglePanel(event: MouseEvent): void {
    event.stopPropagation();
    if (this.showPanel) {
      this.closePanel('toggle');
    } else {
      this.openPanel();
    }
  }

  onSearchInput(event: Event): void {
    this.searchQuery = (event.target as HTMLInputElement).value;
  }

  onChipMousedown(event: MouseEvent): void {
    event.preventDefault();
  }

  onChipHover(event: MouseEvent, key: string): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.hoveredVarKey = key;
    this.chipTooltipPos = {
      bottom: window.innerHeight - rect.top + 4,
      left:   rect.left + rect.width / 2,
    };
  }

  onChipLeave(): void {
    this.hoveredVarKey = null;
  }

  onChipClick(key: string, event: MouseEvent): void {
    event.stopPropagation();
    this.insert.emit(key);
    this.closePanel('chipClick');
  }

  ngOnDestroy(): void {
    this.closePanel('destroy');
  }

  // ── Open / close ──
  private openPanel(): void {
    this.searchQuery = '';
    this.showPanel = true;
    this.cdr.markForCheck();

    // 面板畫出來之後才接手（搬到 body、掛監聽、定位）
    this.afterRender(() => {
      const panelEl = this.panelRef?.nativeElement;
      if (!panelEl || !this.showPanel) return;

      this._panelEl  = panelEl;
      this._anchorEl = this.triggerRef.nativeElement;

      // Portal panel to body so it is never clipped by ancestor overflow/transform.
      document.body.appendChild(panelEl);

      document.addEventListener('mousedown', this._onDocMousedown, { capture: true });
      document.addEventListener('keydown',   this._onKeydown,   { capture: true });
      this._listenLayout();
      this._listenFocus();

      this._updatePosition();
    });
  }

  /**
   * 捲動、縮放的監聽在 NgZone 外建立：捲動每一幀都會來，在 zone 裡每次都會跑整個 app 的變更偵測。
   * 重新定位只改面板的 style；要關閉時才回到 zone（見 _closeFromLayout）
   */
  private _listenLayout(): void {
    this.zone.runOutsideAngular(() => {
      document.addEventListener('scroll', this._onScroll, { capture: true, passive: true });
      window.addEventListener('resize',   this._onResize, { passive: true });
    });
  }

  /**
   * 焦點從面板裡掉到頁面最外層（沒有落到任何元素）時記下來：情境下拉按 Esc 收起清單後會讓自己失焦，
   * 焦點落在 body。這時面板仍算「焦點在面板裡」：下一次 Esc 由面板關、焦點還給編輯器，
   * 不讓 Esc 傳到外層（例如直接關掉報價視窗，編輯器的失焦存檔來不及做）。
   * 兩種情況會記：焦點離開面板、沒有落到別的元素（focusout）；Esc 交給開著的下拉清單（_onKeydown）。
   * 焦點落到任何元素（focusin）就清掉。只記一個旗標、不改 Angular 狀態，所以在 NgZone 外監聽
   */
  private _focusDroppedFromPanel = false;
  private readonly _onFocusOut = (e: FocusEvent): void => {
    const t = e.target;
    if (e.relatedTarget !== null || !(t instanceof Element)) return;
    if (this._panelEl?.contains(t) || t.closest('app-select-panel')) this._focusDroppedFromPanel = true;
  };
  private readonly _onFocusIn = (): void => { this._focusDroppedFromPanel = false; };

  private _listenFocus(): void {
    this._focusDroppedFromPanel = false;
    this.zone.runOutsideAngular(() => {
      document.addEventListener('focusout', this._onFocusOut, true);
      document.addEventListener('focusin',  this._onFocusIn,  true);
    });
  }

  closePanel(reason: CloseReason): void {
    if (!this.showPanel) return;
    // 面板拿掉之前先看：焦點在面板裡的話，關閉後會掉到頁面最外層
    const focusInPanel = this._focusInPanel();

    // Remove global listeners.
    document.removeEventListener('mousedown', this._onDocMousedown, { capture: true });
    document.removeEventListener('keydown',   this._onKeydown,   { capture: true });
    document.removeEventListener('scroll',    this._onScroll,    { capture: true });
    window.removeEventListener('resize',      this._onResize);
    document.removeEventListener('focusout',  this._onFocusOut, true);
    document.removeEventListener('focusin',   this._onFocusIn,  true);
    this._focusDroppedFromPanel = false;

    this._cancelUpdate?.();
    this._cancelUpdate = null;
    if (this._syncFrame !== null) {
      cancelAnimationFrame(this._syncFrame);
      this._syncFrame = null;
    }

    // Move panel back to :host so Angular can cleanly destroy it via @if.
    if (this._panelEl && this._panelEl.parentNode === document.body) {
      // 關閉動畫：面板由 @if 管，這一輪變更偵測才拿掉；先複製一份，等本尊拿掉後放在原位播縮回
      if (this._playLeave) this._playLeave(...this._leaveCopy(this._panelEl));
      this.elRef.nativeElement.appendChild(this._panelEl);
    }

    this.hoveredVarKey = null;
    this._panelEl  = null;
    this._anchorEl = null;
    this._anchor = null;
    this._anchorLive = false;
    this.inline = false;
    this.query = '';
    this.activeIndex = -1;

    this.showPanel = false;
    this.cdr.markForCheck();
    if (reason !== 'destroy') this.closed.emit({ reason, focusInPanel });
  }

  /** 焦點在面板裡：面板本身，或情境下拉 portal 到 body 的選項清單 */
  private _focusInPanel(): boolean {
    const a = document.activeElement;
    if (!a || a === document.body) return this._focusDroppedFromPanel;
    return !!this._panelEl?.contains(a) || !!a.closest('app-select-panel');
  }

  /**
   * 縮回用的複本。搜尋框打的字 cloneNode 會帶過去（input 的複製規則），清單捲動位置不會，放回頁面後另外補；
   * 滑過變數時的說明泡泡是暫時的，不帶進複本（它是 position: fixed，在縮放中的面板裡會跳位）
   */
  private _leaveCopy(panel: HTMLElement): [HTMLElement, (el: HTMLElement) => void] {
    const copy = panel.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('.tvp-tooltip').forEach((n) => n.remove());
    const scrollTop = panel.querySelector('.tvp-panel__list')?.scrollTop ?? 0;
    return [copy, (el) => {
      const list = el.querySelector('.tvp-panel__list');
      if (list) list.scrollTop = scrollTop;
    }];
  }

  // ── Positioning ──
  private _updatePosition(): void {
    if (!this._panelEl) return;

    // inline 模式每次重新量游標；ⓘ 模式量按鈕 _anchorEl
    let anchorRect: DOMRect | null | undefined;
    if (this.inline) {
      anchorRect = this._anchor?.rect() ?? null;
      // 游標量不到，或整個被捲出可視範圍 → 關閉。使用端再打字時會重新打開（`%%` 和查詢字都還在）
      if (this._anchorLive && (!anchorRect || this._caretOutOfView(anchorRect))) {
        this._closeFromLayout();
        return;
      }
    } else {
      anchorRect = this._anchorEl?.getBoundingClientRect();
    }
    if (!anchorRect) return;

    // 按鈕錨點消失（stepper 切走）→ 關閉。inline 的 caret rect 寬度為 0 屬正常，不誤判。
    if (!this.inline && anchorRect.width === 0 && anchorRect.height === 0) {
      this._closeFromLayout();
      return;
    }

    const panelW = this._panelEl.offsetWidth  || 300;
    const panelH = this._panelEl.offsetHeight || 360;
    const GAP    = 6;
    const MARGIN = 12;
    const vw     = window.innerWidth;
    const vh     = window.innerHeight;

    // Vertical: prefer below trigger; flip above if no room.
    let top = anchorRect.bottom + GAP;
    const above = top + panelH > vh - MARGIN;
    if (above) {
      top = anchorRect.top - GAP - panelH;
    }
    top = Math.max(MARGIN, Math.min(top, vh - panelH - MARGIN));

    // Horizontal: inline 左對齊游標；ⓘ 右對齊 trigger。皆 clamp 進視窗。
    let left = this.inline ? anchorRect.left : anchorRect.right - panelW;
    left = Math.max(MARGIN, Math.min(left, vw - panelW - MARGIN));

    this._panelEl.style.top    = top  + 'px';
    this._panelEl.style.left   = left + 'px';
    // 縮放原點放在觸發點那一側：往下開在面板上緣外，翻到上方在面板下緣外；水平取觸發點中線。
    // 看「有沒有翻」，不看夾進視窗後的位置：面板比上下空間都高時被夾住、蓋到觸發點，仍照原本方向
    const ox = Math.round(Math.max(0, Math.min(panelW, anchorRect.left + anchorRect.width / 2 - left)));
    this._panelEl.style.transformOrigin = !above
      ? `${ox}px ${Math.round(anchorRect.bottom - top)}px`
      : `${ox}px calc(100% + ${Math.round(anchorRect.top - (top + panelH))}px)`;
    this._panelEl.style.bottom = 'auto';
    this._panelEl.style.right  = 'auto';
  }

  /**
   * 游標整個落在可視範圍外（露出一部分不算）。可視範圍＝畫面，再扣掉游標外層每一層會裁切內容的容器
   * （overflow 不是 visible，例如可捲動的視窗內容區、有限高的編輯區）。
   *
   * 畫面用 innerWidth／innerHeight（版面的視窗），不用 visualViewport：
   * - 桌機 Chromium 觸控板放大時，游標座標是版面座標，visualViewport 的寬高變小且有位移，拿它當邊界，
   *   看得到的游標會被判成捲出（面板一開就關）。版面的視窗包住看得到的範圍，不會誤關。
   * - iOS 鍵盤打開時游標座標是可見範圍的座標，innerHeight 不會跟著鍵盤變小：被鍵盤蓋住的游標不算捲出。
   *   寧可少關，不要誤關
   */
  private _caretOutOfView(r: DOMRect): boolean {
    let top = 0, left = 0;
    let bottom = window.innerHeight;
    let right  = window.innerWidth;
    for (let el = this._anchor?.container ?? null; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const b = el.getBoundingClientRect();
      const t = b.top + el.clientTop, l = b.left + el.clientLeft;   // 內容區：扣掉邊框與捲軸
      top = Math.max(top, t);
      left = Math.max(left, l);
      bottom = Math.min(bottom, t + el.clientHeight);
      right  = Math.min(right,  l + el.clientWidth);
    }
    return r.bottom <= top || r.top >= bottom || r.right < left || r.left > right;
  }

  /** 定位時發現要關閉：捲動、縮放的監聽在 NgZone 外，回到 zone 再關，畫面才會更新 */
  private _closeFromLayout(): void {
    this.zone.run(() => this.closePanel('anchorGone'));
  }

  /**
   * 內容改變（篩選、換情境）後重新定位，排兩次：
   * - 下一幀先修一次：使用端沒開合併檢查時，畫面在這個事件裡就更新了，這一次在第一次繪製前就放對位置。
   * - 畫面更新完再修一次：開了合併檢查時，畫面在下一幀才更新，上面那次量到的還是舊內容。
   * 第二次每次都取消還在等的那一筆再重排：舊的那筆可能在新內容畫出來之前就跑，量到上一次的高度
   */
  private _scheduleUpdate(): void {
    this._schedulePositionSync();
    this._cancelUpdate?.();
    this._cancelUpdate = this.afterRender(() => {
      this._cancelUpdate = null;
      this._updatePosition();
    });
  }

  /**
   * 捲動、縮放後重新定位：面板內容沒變，只是觸發點移動了，不用等畫面更新。
   * 用單層 rAF，一幀最多一次，面板每一幀都跟著觸發點（面板是 fixed，晚一幀就會跟觸發點脫開）
   */
  private _schedulePositionSync(): void {
    if (this._syncFrame !== null) return;
    this._syncFrame = requestAnimationFrame(() => {
      this._syncFrame = null;
      this._updatePosition();
    });
  }
}
