import {
  AfterViewChecked, AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, EventEmitter, Input, NgZone,
  OnChanges, Output, QueryList, ViewChild, ViewChildren, inject,
} from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { IconBtnComponent } from '../icon-btn/icon-btn.component';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import type { StatusMark } from '../../types/status-mark';
import { LabelComponent, type LabelColor } from '../label/label.component';

/** 一個頁籤 */
export interface TabItem {
  /** 這個頁籤代表的值；選中時元件的 value 等於它 */
  value: string | number;
  /** 頁籤上的文字 */
  label: string;
  /** 停用：點了、方向鍵都選不到 */
  disabled?: boolean;
  /** 名稱後面的狀態標記（選填） */
  status?: StatusMark | null;
  /** 名稱後面的小標籤（選填），依序顯示成 XXS 的 app-label；文字算進頁籤名稱，報讀軟體一起念 */
  tags?: TabTag[];
}

/** 頁籤名稱後面的一個小標籤 */
export interface TabTag {
  /** 標籤文字 */
  text: string;
  /** 標籤顏色，同 app-label 的 color */
  color: LabelColor;
}

/** 頁籤外觀：底線（預設）或膠囊 */
export type TabsAppearance = 'underline' | 'pill';

let nextId = 0;

/**
 * 頁籤：同一個區塊裡切換幾組內容。只負責頁籤列，下方的內容由使用端自己顯示。
 *
 * 頁籤列是 role="tablist"，每個頁籤是 role="tab" 的原生 button。用 roving tabindex：
 * 只有選中的頁籤（沒有選中時是第一個沒停用的）在 Tab 順序裡，其他用左右方向鍵、Home、End 到，
 * 移過去就選中（自動啟用）。停用的頁籤會跳過。
 * 投影的內容放在 tablist 外面、最後一個頁籤右邊，例如「新增一組」按鈕。
 * 選中的頁籤改變時（含使用端改 value），頁籤列自動捲到看得見它；選中的沒變就不捲。
 *
 * 放不下時（2026-12-23 DS-10 後續）：還有內容的那一側漸淡，浮出一顆箭頭，按一下捲到被切的頁籤整顆露出；
 * 滑鼠停在頁籤列上、上下滾輪也會左右捲（桌機滑鼠多半只有上下滾輪）。觸控裝置不出箭頭，只留漸淡。
 * 捲動、滾輪、大小變化的監聽都在 Angular 的變更偵測外面跑，箭頭與漸淡直接切 class，不經過範本。
 */
@Component({
  selector: 'app-tabs',
  standalone: true,
  imports: [IconComponent, IconBtnComponent, TooltipDirective, LabelComponent],
  templateUrl: './tabs.component.html',
  styleUrls: ['./tabs.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsComponent implements OnChanges, AfterViewInit, AfterViewChecked {
  private readonly baseId = `app-tabs-${++nextId}`;
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  /** 上次捲進畫面的選中頁籤（位置＋value）；沒變就不再捲，免得把使用者自己捲的位置拉回去 */
  private revealedKey: string | null = null;
  private needsReveal = false;
  /** 上一次自動捲到的位置；捲動事件的位置跟它不同，就是使用者自己捲的 */
  private autoLeft = 0;
  /** 上一次自動捲動之後，使用者有沒有自己捲過（滾輪、按箭頭、觸控板）；捲過就不因為大小改變再捲 */
  private userScrolled = false;
  /** 按箭頭的平滑捲動還沒到的目標；連按時從這裡接著算 */
  private pageTarget: number | null = null;
  /** 滑鼠在哪一顆箭頭上（箭頭消失時用來保留點擊範圍） */
  private readonly hovered = new Set<HTMLElement>();

  /** 頁籤；value 不能重複 */
  @Input({ required: true }) items: TabItem[] = [];
  /** 選中的頁籤的 value；null＝都沒選中 */
  @Input() value: string | number | null = null;
  /** 頁籤列的名稱，報讀軟體會念；必填 */
  @Input({ required: true }) ariaLabel = '';
  /** 內容外框的 id（選填）；給了的話每個頁籤用 aria-controls 指向它 */
  @Input() panelId = '';
  /**
   * 外觀：underline（預設）是底線樣式；pill 是膠囊，頁籤放在半透明白底的圓角托盤裡，選中的頁籤深灰底白字。
   * 兩種外觀的鍵盤、報讀、捲動行為一樣
   */
  @Input() appearance: TabsAppearance = 'underline';

  /** 選中另一個頁籤時觸發（點擊、方向鍵、Home、End）；點已選中的頁籤不觸發 */
  @Output() valueChange = new EventEmitter<string | number>();

  @ViewChildren('tabBtn') private tabBtns!: QueryList<ElementRef<HTMLButtonElement>>;
  @ViewChild('list') private listRef?: ElementRef<HTMLElement>;
  @ViewChild('arrowLeft') private arrowLeftRef?: ElementRef<HTMLElement>;
  @ViewChild('arrowRight') private arrowRightRef?: ElementRef<HTMLElement>;

  ngOnChanges(): void {
    const i = this.items.findIndex(t => t.value === this.value);
    const key = i < 0 ? null : `${i}:${typeof this.value}:${this.value}`;
    if (key === this.revealedKey) return;
    this.revealedKey = key;
    this.needsReveal = key !== null;
  }

  ngAfterViewInit(): void {
    const list = this.listRef?.nativeElement;
    const arrows = [this.arrowLeftRef?.nativeElement, this.arrowRightRef?.nativeElement];
    if (!list) return;
    // 箭頭只給滑鼠用。圖示按鈕沒有 tabindex 的輸入，從這裡設在它的內層按鈕上（不替圖示按鈕加公開輸入：
    // 「鍵盤到不了的按鈕」只有在 aria-hidden、鍵盤另有路可走時才合理，這個例外只留在頁籤裡）
    for (const a of arrows) a?.querySelectorAll<HTMLElement>('button').forEach(b => (b.tabIndex = -1));
    this.zone.runOutsideAngular(() => {
      const onScroll = () => this.onScroll();
      const onWheel = (e: WheelEvent) => this.onWheel(e);
      list.addEventListener('scroll', onScroll, { passive: true });
      // 要能擋掉頁面捲動，不能是被動監聽
      list.addEventListener('wheel', onWheel, { passive: false });
      const hover = arrows.filter((a): a is HTMLElement => !!a).map(a => {
        const enter = () => this.hovered.add(a);
        const leave = () => { this.hovered.delete(a); a.classList.remove('is-ghost'); };
        a.addEventListener('pointerenter', enter);
        a.addEventListener('pointerleave', leave);
        return () => { a.removeEventListener('pointerenter', enter); a.removeEventListener('pointerleave', leave); };
      });
      // 頁籤列、每個頁籤的大小一變（外框縮放、頁籤增減、字型載入），就重新判斷箭頭
      const ro = new ResizeObserver(() => this.onResize());
      const observe = () => {
        ro.disconnect();
        ro.observe(list);
        this.tabBtns.forEach(t => ro.observe(t.nativeElement));
      };
      observe();
      const sub = this.tabBtns.changes.subscribe(() => observe());
      this.destroyRef.onDestroy(() => {
        list.removeEventListener('scroll', onScroll);
        list.removeEventListener('wheel', onWheel);
        hover.forEach(off => off());
        sub.unsubscribe();
        ro.disconnect();
      });
    });
    this.updateArrows();
  }

  /** 畫面更新完才量得到新頁籤的位置，所以在這裡捲 */
  ngAfterViewChecked(): void {
    if (!this.needsReveal) return;
    this.needsReveal = false;
    this.revealSelected();
  }

  /**
   * 用鍵盤把焦點移到頁籤時（Tab 進來、方向鍵），捲到避開兩側箭頭：瀏覽器自己只捲到剛好看得到，會停在箭頭底下。
   * 滑鼠點的不在這裡捲：按下時就捲，頁籤會從游標底下移走，放開時點不到它；點了會選中，選中改變時再捲
   */
  onFocusIn(event: FocusEvent): void {
    const tab = (event.target as HTMLElement | null)?.closest<HTMLElement>('[role="tab"]');
    if (!tab || !tab.matches(':focus-visible')) return;
    this.reveal(tab);
  }

  /** 按箭頭：捲到被切的那顆整顆露出，停在另一側箭頭旁。箭頭沒亮（剛消失、滑鼠還在上面）時不做事 */
  page(dir: 1 | -1): void {
    const list = this.listRef?.nativeElement;
    const arrow = (dir > 0 ? this.arrowRightRef : this.arrowLeftRef)?.nativeElement;
    if (!list || !arrow?.classList.contains('is-on')) return;
    const z = this.fadeWidth();
    const w = list.clientWidth;
    // 平滑捲動還沒停時又按一次，從上一次的目標接著算；從捲到一半的位置算，連按兩下可能只捲了一下的距離
    const base = this.pageTarget ?? list.scrollLeft;
    const tabs = this.tabBtns.map(t => this.span(t.nativeElement));
    const cut = dir > 0
      ? tabs.find(t => t.x1 > base + w - z + 0.5)
      : [...tabs].reverse().find(t => t.x0 < base + z - 0.5);
    let to = cut ? (dir > 0 ? cut.x0 - z : cut.x1 - (w - z)) : base + dir * w * 0.8;
    if (Math.abs(to - base) < 1) to = base + dir * w * 0.8;
    to = cut ? this.snapEnds(to, cut, z) : this.clamp(to);
    this.pageTarget = to;
    this.userScrolled = true;
    list.scrollTo({ left: to, behavior: this.reducedMotion() ? 'auto' : 'smooth' });
  }

  /** 第 i 個頁籤的 id */
  tabId(index: number): string {
    return `${this.baseId}-tab-${index}`;
  }

  /** 選中頁籤的 id，給內容外框的 aria-labelledby 用；都沒選中時是 null */
  get selectedTabId(): string | null {
    const i = this.items.findIndex(t => t.value === this.value);
    return i < 0 ? null : this.tabId(i);
  }

  /** 在 Tab 順序裡的頁籤：選中且沒停用的；沒有就是第一個沒停用的 */
  get focusableIndex(): number {
    const sel = this.items.findIndex(t => t.value === this.value && !t.disabled);
    return sel >= 0 ? sel : this.items.findIndex(t => !t.disabled);
  }

  select(index: number): void {
    const tab = this.items[index];
    if (!tab || tab.disabled || tab.value === this.value) return;
    this.valueChange.emit(tab.value);
  }

  onKeydown(event: KeyboardEvent, index: number): void {
    let target = -1;
    switch (event.key) {
      case 'ArrowRight': target = this.step(index, 1); break;
      case 'ArrowLeft': target = this.step(index, -1); break;
      case 'Home': target = this.step(-1, 1); break;
      case 'End': target = this.step(this.items.length, -1); break;
      default: return;
    }
    event.preventDefault();
    if (target < 0 || target === index) return;
    this.tabBtns.get(target)?.nativeElement.focus();
    this.select(target);
  }

  private revealSelected(): void {
    const i = this.items.findIndex(t => t.value === this.value);
    const tab = i < 0 ? undefined : this.tabBtns?.get(i)?.nativeElement;
    if (tab) this.reveal(tab);
  }

  /**
   * 把頁籤捲進頁籤列看得到的範圍，避開兩側箭頭與漸淡。捲軸藏起來，看不到的選中頁籤使用者找不到。
   * 只改頁籤列自己的 scrollLeft，不用 scrollIntoView，外面的頁面不會跟著捲。
   * 頁籤比「頁籤列扣掉兩側漸淡」還寬時，以左邊對齊為準。
   */
  private reveal(tab: HTMLElement): void {
    const list = this.listRef?.nativeElement;
    if (!list) return;
    const z = this.fadeWidth();
    const w = list.clientWidth;
    const p = list.scrollLeft;
    const t = this.span(tab);
    let to = p;
    if (t.x1 - t.x0 > w - 2 * z) to = t.x0 - z;
    else if (t.x1 > p + w - z) to = t.x1 - (w - z);
    else if (t.x0 < p + z) to = t.x0 - z;
    to = this.snapEnds(to, t, z);
    this.pageTarget = null;
    this.userScrolled = false;
    this.autoLeft = to;
    if (Math.abs(to - p) >= 0.5) list.scrollLeft = to;
    this.updateArrows();
  }

  /**
   * 離盡頭不到一個漸淡寬就直接捲到底，不留幾 px 讓那一側的箭頭一直在；
   * 但捲到底之後，要露出的那顆（t）仍要整顆在兩側箭頭外，不然停在原本算的位置（原型發現會把選中的捲回箭頭底下）
   */
  private snapEnds(to: number, t: { x0: number; x1: number }, z: number): number {
    const list = this.listRef!.nativeElement;
    const max = list.scrollWidth - list.clientWidth;
    const w = list.clientWidth;
    to = this.clamp(to);
    const clearAt = (pos: number) => {
      const zl = pos > 1 ? z : 0;
      const zr = pos < max - 1 ? z : 0;
      return t.x0 >= pos + zl - 0.5 && t.x1 <= pos + w - zr + 0.5;
    };
    if (max - to < z && clearAt(max)) return max;
    if (to < z && clearAt(0)) return 0;
    return to;
  }

  private clamp(to: number): number {
    const list = this.listRef!.nativeElement;
    return Math.max(0, Math.min(list.scrollWidth - list.clientWidth, to));
  }

  /** 頁籤在頁籤列捲動內容裡的左右位置（不受目前捲到哪裡影響） */
  private span(tab: HTMLElement): { x0: number; x1: number } {
    const list = this.listRef!.nativeElement;
    const r = tab.getBoundingClientRect();
    const x0 = r.left - list.getBoundingClientRect().left + list.scrollLeft;
    return { x0, x1: x0 + r.width };
  }

  /** 箭頭與漸淡佔的寬度：樣式裡的 --_fade（膠囊 40、底線 36、觸控 32），只有一個來源 */
  private fadeWidth(): number {
    const list = this.listRef?.nativeElement;
    return list ? parseFloat(getComputedStyle(list).getPropertyValue('--_fade')) || 0 : 0;
  }

  private reducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** 該側還有超過 1px 沒露出就亮箭頭、漸淡；不到 1px 是捲動的小數誤差 */
  private updateArrows(): void {
    const list = this.listRef?.nativeElement;
    if (!list) return;
    const max = list.scrollWidth - list.clientWidth;
    const left = max > 1 && list.scrollLeft > 1;
    const right = max > 1 && list.scrollLeft < max - 1;
    list.classList.toggle('is-more-l', left);
    list.classList.toggle('is-more-r', right);
    this.toggleArrow(this.arrowLeftRef?.nativeElement, left);
    this.toggleArrow(this.arrowRightRef?.nativeElement, right);
  }

  /** 箭頭消失時滑鼠還在上面：變透明但保留點擊範圍，滑鼠離開才移除，免得連按時最後一下點到底下的頁籤 */
  private toggleArrow(arrow: HTMLElement | undefined, show: boolean): void {
    if (!arrow) return;
    const was = arrow.classList.contains('is-on');
    arrow.classList.toggle('is-on', show);
    if (show) arrow.classList.remove('is-ghost');
    else if (was && this.hovered.has(arrow)) arrow.classList.add('is-ghost');
  }

  private onScroll(): void {
    const list = this.listRef!.nativeElement;
    const max = list.scrollWidth - list.clientWidth;
    // 位置跟上一次自動捲到的不同（瀏覽器因為內容變短而往回收的不算），就是使用者自己捲的
    if (Math.abs(list.scrollLeft - Math.min(this.autoLeft, max)) > 1) this.userScrolled = true;
    if (this.pageTarget !== null && Math.abs(list.scrollLeft - this.pageTarget) <= 1) this.pageTarget = null;
    this.updateArrows();
  }

  /**
   * 滾輪：上下為主的滾動改成左右捲（桌機滑鼠多半只有上下滾輪，沒辦法左右捲）。
   * 捲到那個方向的盡頭就不攔，交還給頁面；左右為主（觸控板左右滑、Shift＋滾輪）、按住 Ctrl（縮放）不攔
   */
  private onWheel(e: WheelEvent): void {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    const list = this.listRef!.nativeElement;
    const max = list.scrollWidth - list.clientWidth;
    // 單位不是像素時換算：Firefox 的滑鼠滾輪用「行」，一行算 16px；「頁」算頁籤列的寬
    const dy = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 16
      : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? e.deltaY * list.clientWidth : e.deltaY;
    if ((dy > 0 && list.scrollLeft >= max - 1) || (dy < 0 && list.scrollLeft <= 1)) return;
    e.preventDefault();
    this.pageTarget = null;
    this.userScrolled = true;
    list.scrollLeft += dy;
    this.updateArrows();
  }

  /** 大小改變：重新判斷箭頭；使用者沒自己捲過時，選中的頁籤再捲進來（字型載入後頁籤變寬，會停在箭頭底下） */
  private onResize(): void {
    if (!this.userScrolled) this.revealSelected();
    this.updateArrows();
  }

  /** 從 from 往 dir 方向找下一個沒停用的頁籤，到頭就繞回另一端；都停用時回 -1 */
  private step(from: number, dir: 1 | -1): number {
    const n = this.items.length;
    for (let k = 1; k <= n; k++) {
      const i = (((from + dir * k) % n) + n) % n;
      if (!this.items[i].disabled) return i;
    }
    return -1;
  }
}
