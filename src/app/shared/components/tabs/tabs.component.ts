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
  /**
   * 上一次自動捲動之後，使用者有沒有自己捲過；捲過就不因為大小改變再捲。
   * 只由真的使用者輸入設（滾輪、觸控板、手指或筆按下、滑鼠中鍵、按箭頭），不從捲動位置的差推論：
   * 字型載入、內容變短時瀏覽器自己改捲動位置，用位置差推論會誤判成使用者捲過，之後就不再捲回選中的頁籤
   */
  private userScrolled = false;
  /** 按箭頭的平滑捲動還沒到的目標；連按時從這裡接著算 */
  private pageTarget: number | null = null;
  /** 滑鼠在哪一顆箭頭上（箭頭消失時用來保留點擊範圍） */
  private readonly hovered = new Set<HTMLElement>();
  /** 手指、筆離開箭頭後，等一下才當成離開（見 ngAfterViewInit） */
  private readonly leaveTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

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
  @ViewChild('viewport') private viewportRef?: ElementRef<HTMLElement>;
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
    const viewport = this.viewportRef?.nativeElement;
    const arrows = [this.arrowLeftRef?.nativeElement, this.arrowRightRef?.nativeElement];
    if (!list || !viewport) return;
    // 箭頭只給滑鼠用。圖示按鈕沒有 tabindex 的輸入，從這裡設在它的內層按鈕上（不替圖示按鈕加公開輸入：
    // 「鍵盤到不了的按鈕」只有在 aria-hidden、鍵盤另有路可走時才合理，這個例外只留在頁籤裡）
    for (const a of arrows) a?.querySelectorAll<HTMLElement>('button').forEach(b => (b.tabIndex = -1));
    this.zone.runOutsideAngular(() => {
      const onScroll = () => this.onScroll();
      const onWheel = (e: WheelEvent) => this.onWheel(e);
      // 手指、筆在頁籤列上按下（接著可能拖著捲），或滑鼠中鍵按下（自動捲動）：之後的捲動是使用者捲的
      const onPointerDown = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' || e.button === 1) this.markUserScroll();
      };
      list.addEventListener('scroll', onScroll, { passive: true });
      list.addEventListener('pointerdown', onPointerDown, { passive: true });
      // 掛在可視區而不是頁籤列：游標停在箭頭上（剛按完箭頭時最常停在那裡）滾輪也要左右捲；箭頭不在頁籤列裡面。
      // 要能擋掉頁面捲動，不能是被動監聽
      viewport.addEventListener('wheel', onWheel, { passive: false });
      const hover = arrows.filter((a): a is HTMLElement => !!a).map(a => {
        const drop = () => { this.leaveTimers.delete(a); this.hovered.delete(a); a.classList.remove('is-ghost'); };
        const enter = () => {
          clearTimeout(this.leaveTimers.get(a));
          this.leaveTimers.delete(a);
          this.hovered.add(a);
        };
        // 手指、筆一放開就發 pointerleave；連點時箭頭在兩下之間消失，馬上當成離開的話，下一下會點到底下的頁籤。
        // 所以等 700ms（比連點的間隔長）才當成離開；滑鼠照實際離開
        const leave = (e: PointerEvent) => {
          clearTimeout(this.leaveTimers.get(a));
          if (e.pointerType === 'touch' || e.pointerType === 'pen') this.leaveTimers.set(a, setTimeout(drop, 700));
          else drop();
        };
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
        list.removeEventListener('pointerdown', onPointerDown);
        viewport.removeEventListener('wheel', onWheel);
        hover.forEach(off => off());
        this.leaveTimers.forEach(t => clearTimeout(t));
        this.leaveTimers.clear();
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
    // 被切的那顆比「頁籤列扣掉兩側漸淡」還寬時，跟捲進畫面一樣以左邊對齊（停在右箭頭旁會把它的左半推出去）
    const wide = !!cut && cut.x1 - cut.x0 > w - 2 * z;
    // 取整數的方向同 reveal()：左邊對齊捨去、右邊對齊進位
    let to = !cut ? base : dir > 0 || wide ? Math.floor(cut.x0 - z) : Math.ceil(cut.x1 - (w - z));
    // 沒有被切的頁籤（剩下的只是內距），或算出來沒往按的方向走（例如已經在一顆很寬的頁籤中間）：
    // 改捲 0.8 個頁籤列寬，連按才走得到後面的頁籤
    if ((to - base) * dir < 1) to = this.clamp(base + dir * w * 0.8);
    else if (cut) to = this.snapEnds(to, cut, z);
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
    // 瀏覽器只存整數的捲動位置（WebKit 捨去小數、Chromium 與 Firefox 四捨五入），
    // 所以往「讓頁籤更露出」的方向取整數：左邊對齊捨去、右邊對齊進位，不然邊緣會停進漸淡裡不到 1px
    let to = p;
    if (t.x1 - t.x0 > w - 2 * z) to = Math.floor(t.x0 - z);
    else if (t.x1 > p + w - z) to = Math.ceil(t.x1 - (w - z));
    else if (t.x0 < p + z) to = Math.floor(t.x0 - z);
    to = this.snapEnds(to, t, z);
    const smoothing = this.pageTarget !== null;
    this.pageTarget = null;
    this.userScrolled = false;
    // 按箭頭的平滑捲動還在跑時，位置不用變也要寫一次：瞬間捲動會中止進行中的平滑捲動，
    // 不中止的話動畫跑完會把這顆帶到箭頭底下
    if (smoothing || Math.abs(to - p) >= 0.5) list.scrollTo({ left: to, behavior: 'instant' as ScrollBehavior });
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
    if (this.pageTarget !== null && Math.abs(list.scrollLeft - this.pageTarget) <= 1) this.pageTarget = null;
    this.updateArrows();
  }

  /**
   * 滾輪：上下為主的滾動改成左右捲（桌機滑鼠多半只有上下滾輪，沒辦法左右捲）。
   * 捲到那個方向的盡頭就不攔，交還給頁面；左右為主（觸控板左右滑、Shift＋滾輪）、按住 Ctrl（縮放）不攔
   */
  private onWheel(e: WheelEvent): void {
    if (e.ctrlKey) return;
    // 左右為主：瀏覽器自己捲頁籤列，算使用者捲的（也會中止按箭頭的平滑捲動）
    if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) { this.markUserScroll(); return; }
    // 同一個手勢裡前面的事件沒攔，後面的就擋不掉頁面捲動：這時不自己捲，免得頁面和頁籤列一起捲
    if (!e.cancelable) return;
    const list = this.listRef!.nativeElement;
    const max = list.scrollWidth - list.clientWidth;
    // 單位不是像素時換算：Firefox 的滑鼠滾輪用「行」，一行算 16px；「頁」算頁籤列的寬
    const dy = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 16
      : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? e.deltaY * list.clientWidth : e.deltaY;
    if ((dy > 0 && list.scrollLeft >= max - 1) || (dy < 0 && list.scrollLeft <= 1)) return;
    e.preventDefault();
    this.markUserScroll();
    list.scrollLeft += dy;
    this.updateArrows();
  }

  /** 使用者自己捲：不再因為大小改變自動捲；也中止按箭頭的平滑捲動（下次按箭頭從目前位置算） */
  private markUserScroll(): void {
    this.userScrolled = true;
    this.pageTarget = null;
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
