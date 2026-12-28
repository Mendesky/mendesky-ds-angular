import {
  AfterViewChecked, AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, EventEmitter, Input, NgZone,
  OnChanges, Output, QueryList, ViewChild, ViewChildren, inject,
} from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { IconBtnComponent } from '../icon-btn/icon-btn.component';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import type { StatusMark } from '../../types/status-mark';
import { LabelComponent, type LabelColor, type LabelShape } from '../label/label.component';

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
  /** 名稱前面的小標籤（選填），同 tags 的畫法；報讀照畫面順序，先念這些再念名稱。沒給或空陣列不留位置 */
  prefixTags?: TabTag[];
  /**
   * 不參加平分（選填）：layout="equal" 時這顆照內容寬，其餘的平分剩下的寬度。
   * 只在 equal 有作用；預設 layout 本來就照內容寬
   */
  contentWidth?: boolean;
  /**
   * 這顆後面畫一條分隔線（選填），把前後兩群頁籤分開。線不是頁籤：方向鍵、Home、End 不會停在線上，報讀軟體不念。
   * 最後一顆設了不畫；停用的頁籤後面照畫
   */
  dividerAfter?: boolean;
}

/** 頁籤名稱後面的一個小標籤 */
export interface TabTag {
  /** 標籤文字 */
  text: string;
  /** 標籤顏色，同 app-label 的 color */
  color: LabelColor;
  /** 外框形狀，同 app-label 的 shape：default（預設）圓角 4px；round 全圓角 */
  shape?: LabelShape;
}

/** 頁籤外觀：底線（預設）或膠囊 */
export type TabsAppearance = 'underline' | 'pill';

/** 頁籤寬度：content（預設）照內容寬、靠左；equal 撐滿外層，頁籤平分寬度 */
export type TabsLayout = 'content' | 'equal';

let nextId = 0;

/**
 * 頁籤：同一個區塊裡切換幾組內容。只負責頁籤列，下方的內容由使用端自己顯示。
 *
 * 頁籤列是 role="tablist"，每個頁籤是 span role="tab"（2026-12-28 從原生 button 改：按鈕裡的字瀏覽器不讓人反白，
 * Safari 連 user-select 都不理）。原生按鈕做掉的 Enter、空白鍵由元件自己做。選中的那顆字可以反白，其他點了就是切換。
 * 用 roving tabindex：
 * 只有選中的頁籤（沒有選中時是第一個沒停用的）在 Tab 順序裡，其他用左右方向鍵、Home、End 到，
 * 移過去就選中（自動啟用）。停用的頁籤會跳過。
 * 投影的內容放在 tablist 外面、最後一個頁籤右邊，例如「新增一組」按鈕。
 * 選中的頁籤改變時（含使用端改 value），頁籤列自動捲到看得見它；選中的沒變就不捲。
 *
 * 放不下時（2026-12-23 DS-10 後續）：還有內容的那一側漸淡，浮出一顆箭頭，按一下捲到被切的頁籤整顆露出；
 * 滑鼠停在頁籤列或箭頭上、上下滾輪也會左右捲（桌機滑鼠多半只有上下滾輪）。觸控裝置不出箭頭，只留漸淡。
 * 捲動、滾輪、大小變化的監聽都在 Angular 的變更偵測外面跑，箭頭與漸淡直接切 class，不經過範本。
 */
@Component({
  selector: 'app-tabs',
  standalone: true,
  imports: [IconComponent, IconBtnComponent, TooltipDirective, LabelComponent],
  templateUrl: './tabs.component.html',
  // 平分時元件本身也撐滿：外層是左右排的 flex 容器時，元件預設只照內容寬
  host: { '[class.tabs-host--equal]': "layout === 'equal'" },
  styleUrls: ['./tabs.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsComponent implements OnChanges, AfterViewInit, AfterViewChecked {
  private readonly baseId = `app-tabs-${++nextId}`;
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostRef: ElementRef<HTMLElement> = inject(ElementRef);
  /** 上次捲進畫面的選中頁籤（位置＋value）；沒變就不再捲，免得把使用者自己捲的位置拉回去 */
  private revealedKey: string | null = null;
  private needsReveal = false;
  /** 輸入改了（頁籤、寬度模式、分隔線）：畫面更新完重新判斷箭頭。見 ngAfterViewChecked */
  private needsMeasure = false;
  /** 排到下一個畫面量外層方向的 requestAnimationFrame id，見 onResize */
  private syncFrame = 0;
  /**
   * 上一次自動捲動之後，使用者有沒有自己捲過；捲過就不因為大小改變再捲。
   * 只由真的使用者輸入設（滾輪、觸控板、手指或筆按下、滑鼠中鍵、按箭頭），不從捲動位置的差推論：
   * 字型載入、內容變短時瀏覽器自己改捲動位置，用位置差推論會誤判成使用者捲過，之後就不再捲回選中的頁籤
   */
  private userScrolled = false;
  /** 按箭頭的平滑捲動還沒到的目標；連按時從這裡接著算。使用者自己捲就清掉，下次從目前位置算 */
  private pageTarget: number | null = null;
  /**
   * 按箭頭發出、可能還在跑的平滑捲動的終點。跟 pageTarget 分開：左右滾輪、手指不清掉它，
   * 因為瀏覽器自己捲時不一定會中止程式發的平滑捲動，動畫可能照樣跑到終點。
   * 上下滾輪由元件自己寫捲動位置，三種瀏覽器都會因此中止動畫，所以那條路徑會清掉。
   * 其餘到終點附近、捲動停下（scrollend）、或保險的計時器到了才清掉
   */
  private smoothTo: number | null = null;
  private smoothTimer: ReturnType<typeof setTimeout> | undefined;
  /** 上一段按箭頭的平滑捲動結束的時間（手指離開箭頭後，從這時再等 700ms 才當成離開） */
  private smoothEndedAt = 0;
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
  /**
   * 頁籤寬度：content（預設）照內容寬、靠左，膠囊托盤跟著內容寬；
   * equal 撐滿外層（膠囊托盤也撐滿），頁籤平分寬度、文字置中，尾端的自訂內容靠右。
   * 放不下時每顆退回內容寬、頁籤列左右捲動，跟 content 一樣
   */
  @Input() layout: TabsLayout = 'content';

  /** 選中另一個頁籤時觸發（點擊、Enter、空白鍵、方向鍵、Home、End）；點已選中的頁籤不觸發 */
  @Output() valueChange = new EventEmitter<string | number>();

  @ViewChildren('tabBtn') private tabBtns!: QueryList<ElementRef<HTMLElement>>;
  /** 空白鍵在哪一顆按下；放開時還在同一顆才選（同原生按鈕）。失焦就清掉：按住時離開，放開不算 */
  private spaceDown = -1;
  /** 這一串連點裡，切過去的那顆沒選中的頁籤（-1＝沒有），見 onListMousedown */
  private pressedUnselected = -1;
  @ViewChild('list') private listRef?: ElementRef<HTMLElement>;
  @ViewChild('viewport') private viewportRef?: ElementRef<HTMLElement>;
  @ViewChild('arrowLeft') private arrowLeftRef?: ElementRef<HTMLElement>;
  @ViewChild('arrowRight') private arrowRightRef?: ElementRef<HTMLElement>;

  ngOnChanges(): void {
    this.needsMeasure = true;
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
    this.syncOuterDirection();
    // 箭頭只給滑鼠用。圖示按鈕沒有 tabindex 的輸入，從這裡設在它的內層按鈕上（不替圖示按鈕加公開輸入：
    // 「鍵盤到不了的按鈕」只有在 aria-hidden、鍵盤另有路可走時才合理，這個例外只留在頁籤裡）
    for (const a of arrows) a?.querySelectorAll<HTMLElement>('button').forEach(b => (b.tabIndex = -1));
    this.zone.runOutsideAngular(() => {
      const onScroll = () => this.onScroll();
      const onScrollEnd = () => this.settleSmooth();
      // 頁籤列本身拿到焦點（Firefox 會讓捲動區可以 Tab 到）時用方向鍵捲：算使用者捲的，之後大小改變不拉回選中的頁籤。
      // 只看頁籤列本身：頁籤上的方向鍵是換頁籤，換完會捲到新頁籤
      // Tab、Shift+Tab 是移出頁籤列，不是捲動，不算
      const onListKeydown = (e: KeyboardEvent) => {
        if (e.target === list && e.key !== 'Tab') this.markUserScroll();
      };
      const onWheel = (e: WheelEvent) => this.onWheel(e);
      // 手指、筆在頁籤列上按下（接著可能拖著捲），或滑鼠中鍵按下（自動捲動）：之後的捲動是使用者捲的
      const onPointerDown = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' || e.button === 1) this.markUserScroll();
      };
      list.addEventListener('scroll', onScroll, { passive: true });
      list.addEventListener('scrollend', onScrollEnd, { passive: true });
      list.addEventListener('keydown', onListKeydown);
      list.addEventListener('pointerdown', onPointerDown, { passive: true });
      // 掛在可視區而不是頁籤列：游標停在箭頭上（剛按完箭頭時最常停在那裡）滾輪也要左右捲；箭頭不在頁籤列裡面。
      // 要能擋掉頁面捲動，不能是被動監聽
      viewport.addEventListener('wheel', onWheel, { passive: false });
      const hover = arrows.filter((a): a is HTMLElement => !!a).map(a => {
        const drop = () => { this.leaveTimers.delete(a); this.hovered.delete(a); a.classList.remove('is-ghost'); };
        // 手指放開後要等的那一下：按箭頭的平滑捲動還在跑（頁籤列很寬時可能超過 700ms）時箭頭還沒消失，
        // 等它停下、箭頭消失之後，再等 700ms 才當成離開
        const dropLater = () => {
          const wait = this.smoothTo !== null ? 100 : 700 - (performance.now() - this.smoothEndedAt);
          if (wait > 0) this.leaveTimers.set(a, setTimeout(dropLater, wait));
          else drop();
        };
        const enter = () => {
          clearTimeout(this.leaveTimers.get(a));
          this.leaveTimers.delete(a);
          this.hovered.add(a);
        };
        // 手指、筆一放開就發 pointerleave；連點時箭頭在兩下之間消失，馬上當成離開的話，下一下會點到底下的頁籤。
        // 所以等 700ms（比連點的間隔長）才當成離開；滑鼠照實際離開
        const leave = (e: PointerEvent) => {
          clearTimeout(this.leaveTimers.get(a));
          if (e.pointerType === 'touch' || e.pointerType === 'pen') this.leaveTimers.set(a, setTimeout(dropLater, 700));
          else drop();
        };
        a.addEventListener('pointerenter', enter);
        a.addEventListener('pointerleave', leave);
        return () => { a.removeEventListener('pointerenter', enter); a.removeEventListener('pointerleave', leave); };
      });
      // 元件、頁籤列、每個頁籤的大小一變（外框縮放、頁籤增減、字型載入），就重新判斷箭頭
      const ro = new ResizeObserver(() => this.onResize());
      // 元件本身也看：外層改成上下排時元件被撐高，頁籤列和頁籤的大小卻不變，要靠它重新量外層的方向
      const observe = () => {
        ro.disconnect();
        ro.observe(this.hostRef.nativeElement);
        ro.observe(list);
        this.tabBtns.forEach(t => ro.observe(t.nativeElement));
      };
      observe();
      const sub = this.tabBtns.changes.subscribe(() => observe());
      this.destroyRef.onDestroy(() => {
        list.removeEventListener('scroll', onScroll);
        list.removeEventListener('scrollend', onScrollEnd);
        list.removeEventListener('keydown', onListKeydown);
        clearTimeout(this.smoothTimer);
        cancelAnimationFrame(this.syncFrame);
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
    if (this.needsReveal) {
      this.needsReveal = false;
      this.revealSelected();
    }
    // 頁籤列和頁籤的大小沒變、但放不下的量變了時，大小監聽不會發：例如切換 layout 時全圓角前置標籤那顆只換左內距
    // （內容區寬度不變），或只打開某顆的分隔線。所以輸入一改，畫面更新完就重新判斷一次
    // 只重新判斷箭頭，不捲回選中的頁籤：只換了頁籤內容時，使用者捲到的位置要留著
    if (this.needsMeasure) {
      this.needsMeasure = false;
      this.syncOuterDirection();
      this.updateArrows();
    }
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
    // 已經在往同一個終點捲（例如捲到盡頭後又按）：不再發一次。WebKit 對同一個終點重發平滑捲動，偶爾會停在離終點 2px
    if (this.smoothTo !== null && Math.abs(to - this.smoothTo) < 0.5) return;
    if (this.reducedMotion()) list.scrollTo({ left: to, behavior: 'auto' });
    else this.smoothScroll(list, to);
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
      // 原生按鈕的 Enter（按下就選）、空白鍵（放開才選、按下不捲頁面）換成自己做。
      // 擋掉預設也讓外層看得出已經處理過：平台表單「Enter 換下一欄」只略過 button，靠 defaultPrevented 才不搶焦點。
      // 按住不放的連發不重複選
      case 'Enter':
        event.preventDefault();
        if (!event.repeat) this.select(index);
        return;
      case ' ':
        event.preventDefault();
        if (!event.repeat) this.spaceDown = index;
        return;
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

  onKeyup(event: KeyboardEvent, index: number): void {
    if (event.key !== ' ') return;
    const down = this.spaceDown;
    this.spaceDown = -1;
    if (down === index) this.select(index);
  }

  onBlur(): void {
    this.spaceDown = -1;
  }

  /**
   * 連點時擋掉反白。使用者 12-28：沒選中的頁籤點了就是切換、不能反白。
   * 連點的第一下就切過去了，後面幾下（點兩下、點三下）落在「已經選中、可以反白」的同一顆上，瀏覽器會選一個詞或一整段。
   * 綁在頁籤列上，頁籤之間的空隙也收得到：
   * - 每一串的第一下重新記：按在沒選中的頁籤上就記下那顆，按在選中的頁籤或空隙上就清掉（上一串記的不會留到這一串）。
   * - 後面幾下按在記下的那顆就擋掉預設（不開始反白）。
   * - 後面幾下按在當下沒選中的另一顆，改記那顆：這一下會切過去，再下一下就是落在它上面。
   * 本來就選中的頁籤照常可以點兩下選詞、點三下選一段。
   */
  onListMousedown(event: MouseEvent): void {
    const target = event.target as Node | null;
    const index = target ? (this.tabBtns?.toArray().findIndex(r => r.nativeElement.contains(target)) ?? -1) : -1;
    const unselected = index >= 0 && this.items[index]?.value !== this.value;
    if (event.detail <= 1) {
      this.pressedUnselected = unselected ? index : -1;
      return;
    }
    if (index < 0) return;
    if (index === this.pressedUnselected) event.preventDefault();
    else if (unselected) this.pressedUnselected = index;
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
    // 按箭頭的平滑捲動還在跑時，用它的終點判斷：動畫停下來的地方才是頁籤最後的位置
    const smoothing = this.smoothTo !== null;
    const p = smoothing ? this.smoothTo! : list.scrollLeft;
    const t = this.span(tab);
    // 瀏覽器只存整數的捲動位置（WebKit 捨去小數、Chromium 與 Firefox 四捨五入），
    // 所以往「讓頁籤更露出」的方向取整數：左邊對齊捨去、右邊對齊進位，不然邊緣會停進漸淡裡不到 1px
    let to = p;
    if (t.x1 - t.x0 > w - 2 * z) to = Math.floor(t.x0 - z);
    else if (t.x1 > p + w - z) to = Math.ceil(t.x1 - (w - z));
    else if (t.x0 < p + z) to = Math.floor(t.x0 - z);
    to = this.snapEnds(to, t, z);
    this.userScrolled = false;
    if (smoothing) {
      // 平滑捲動還在跑：改成平滑捲到新的終點（終點沒變也重發一次）。瞬間捲動停不住它：
      // Chromium 的動畫在另一條執行緒，寫入後還會多跑一段；Firefox 寫同一個位置不會中止；
      // 使用者捲過的話，動畫可能已經停了，重發才會真的捲到這裡。三種瀏覽器都會停在新的終點
      this.pageTarget = to;
      this.smoothScroll(list, to);
    } else {
      this.pageTarget = null;
      if (Math.abs(to - p) >= 0.5) list.scrollTo({ left: to, behavior: 'instant' as ScrollBehavior });
    }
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
    if (this.smoothTo !== null && Math.abs(list.scrollLeft - this.smoothTo) <= 1) this.endSmooth();
    this.updateArrows();
  }

  /** 平滑捲到 to，記下終點；捲動停下的事件不來時（例如瀏覽器不支援），1.5 秒後保險地結束 */
  private smoothScroll(list: HTMLElement, to: number): void {
    this.smoothTo = to;
    clearTimeout(this.smoothTimer);
    // 計時器放在變更偵測外：到點時只切箭頭的 class，不必讓整個 app 跑一次變更偵測
    this.smoothTimer = this.zone.runOutsideAngular(() => setTimeout(() => this.settleSmooth(), 1500));
    list.scrollTo({ left: to, behavior: 'smooth' });
  }

  /**
   * 捲動停下：停在離終點 1～3px 時補一次瞬間捲動（WebKit 實測連按左箭頭到頭會停在 2，左箭頭一直亮、再按不動）。
   * 差更多是使用者自己捲走了，不拉回去
   */
  private settleSmooth(): void {
    const list = this.listRef?.nativeElement;
    const to = this.smoothTo;
    this.endSmooth();
    if (!list || to === null) return;
    const off = Math.abs(list.scrollLeft - to);
    if (off >= 1 && off <= 3) list.scrollTo({ left: to, behavior: 'instant' as ScrollBehavior });
    this.updateArrows();
  }

  private endSmooth(): void {
    if (this.smoothTo !== null) this.smoothEndedAt = performance.now();
    this.smoothTo = null;
    clearTimeout(this.smoothTimer);
  }

  /**
   * 滾輪：上下為主的滾動改成左右捲（桌機滑鼠多半只有上下滾輪，沒辦法左右捲）。
   * 捲到那個方向的盡頭就不攔，交還給頁面；左右為主（觸控板左右滑、Shift＋滾輪）、按住 Ctrl（縮放）不攔
   */
  private onWheel(e: WheelEvent): void {
    // 沒有捲動量（有些觸控板手勢開始、結束時會送）：不算使用者捲過
    if (e.ctrlKey || (e.deltaX === 0 && e.deltaY === 0)) return;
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
    // 元件自己寫捲動位置：三種瀏覽器都會因此中止按箭頭的平滑捲動，終點跟著清掉，
    // 不然下次按箭頭算出同一個終點時，會當成「已經在往那裡捲」而不捲
    this.endSmooth();
    list.scrollLeft += dy;
    this.updateArrows();
  }

  /** 使用者自己捲：不再因為大小改變自動捲；也中止按箭頭的平滑捲動（下次按箭頭從目前位置算） */
  private markUserScroll(): void {
    this.userScrolled = true;
    this.pageTarget = null;
  }

  /** 大小改變：重新判斷箭頭；使用者沒自己捲過時，選中的頁籤再捲進來（字型載入後頁籤變寬，會停在箭頭底下） */
  /**
   * 外層是上下排的 flex 容器時，元件加 tabs-host--in-column：layout="equal" 的 flex: 1 1 0 在上下排長的是高度，
   * 會跟下面的內容區平分高度（樣式分不出外層的方向，見 scss 平分段）。版面改變（例如外層在窄螢幕改成上下排）時頁籤列的大小也會變，
   * 所以跟大小監聽一起重新量。只在有變時才改 class，改了元件大小、大小監聽再發一次時就不會再改
   */
  private syncOuterDirection(): void {
    const host = this.hostRef.nativeElement;
    const outer = host.parentElement ? getComputedStyle(host.parentElement) : null;
    const column = !!outer && outer.display.includes('flex') && outer.flexDirection.startsWith('column');
    if (host.classList.contains('tabs-host--in-column') !== column) host.classList.toggle('tabs-host--in-column', column);
  }

  private onResize(): void {
    // 在大小監聽的回呼裡直接改 class，元件大小在同一輪又變，瀏覽器會報「ResizeObserver loop」。
    // 排到下一個畫面再量外層；改了 class 之後的大小變化，下一個畫面的監聽照常收到
    cancelAnimationFrame(this.syncFrame);
    this.syncFrame = requestAnimationFrame(() => this.syncOuterDirection());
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
