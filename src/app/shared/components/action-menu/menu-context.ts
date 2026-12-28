import { InjectionToken } from '@angular/core';

/**
 * 選單模式的登記窗口：app-action-menu 提供，app-menu-item 注入。
 *
 * 動作選單裡只要有一個 app-menu-item 登記，就進入選單模式：外框變成 role="menu"，
 * 鍵盤與焦點改照選單的規則（方向鍵只在選單項目間移動、Home／End、Tab 關閉、打開時停在選中項、
 * 關閉後焦點回到觸發鈕）。沒有 app-menu-item 的動作選單（篩選面板、選項還是 app-button 的選單）
 * 維持原本的行為，不會被念成選單。
 */
export interface MenuContext {
  register(item: object): void;
  unregister(item: object): void;
  /**
   * 滑過、或用鍵盤移到某一項時呼叫：details 有值就在選單旁邊顯示它的補充說明面板，
   * null（這一項沒有說明）就收起來。選填：使用端自己實作這個介面時不用跟著加
   */
  showDetails?(item: object, details: MenuItemDetails | null): void;
  /** 某一項的說明內容或標題改了：那一項正在顯示時，面板跟著換；不是那一項就不理 */
  updateDetails?(item: object, details: MenuItemDetails | null): void;
}

/** 補充說明面板要顯示的內容，以及要對齊的那一列 */
export interface MenuItemDetails {
  /** 面板標題，用那一項的 label */
  label: string;
  /** 每一個字串是一條 */
  items: readonly string[];
  /** 那一項的元素，面板頂端對齊它 */
  row: HTMLElement;
}

export const MENU_CONTEXT = new InjectionToken<MenuContext>('MENU_CONTEXT');

/** 選單模式下方向鍵走得到的項目：app-menu-item 內層的按鈕，停用的也算 */
const MENU_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemradio"]';

/** 會打開選單的按鈕：aria-haspopup 是 menu 或 true（true 就是 menu）。打開對話框、清單的按鈕不算 */
const MENU_TRIGGER_VALUES = ['menu', 'true'];
const MENU_TRIGGER_SELECTOR = MENU_TRIGGER_VALUES.map((v) => `[aria-haspopup="${v}"]`).join(', ');
/** 上面那些按鈕裡，標著 aria-expanded="true" 的。逗號串起來的選擇器，條件要每一段各自加 */
const EXPANDED_MENU_TRIGGER_SELECTOR = MENU_TRIGGER_VALUES
  .map((v) => `[aria-haspopup="${v}"][aria-expanded="true"]`)
  .join(', ');

/** 本身就是控制項的角色。roving tabindex 的選項、格子這類 tabindex="-1" 的控制項靠它認 */
export const WIDGET_ROLES = [
  'button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'option',
  'menuitem', 'menuitemcheckbox', 'menuitemradio', 'gridcell', 'treeitem',
  'slider', 'spinbutton', 'combobox', 'textbox', 'searchbox',
];

/**
 * 按下去之後由瀏覽器自己決定焦點的元素：Chrome 會把焦點給它，Safari 點按鈕不給、焦點清回 body。
 * 兩種情況都是使用者換去操作別的東西了，選單關掉後不該把焦點拉回自己的觸發鈕。
 * tabindex="-1" 本身不算：對話框卡片這類外框點得到焦點，但點它的空白處跟點空白處一樣
 */
const INTERACTIVE_SELECTOR = [
  'a[href]', 'area[href]', 'button', 'input', 'select', 'textarea', 'summary', 'label', 'iframe',
  '[tabindex]:not([tabindex="-1"])', '[contenteditable]:not([contenteditable="false"])',
  ...WIDGET_ROLES.map((r) => `[role="${r}"]`),
].join(', ');

/** 輸入框、下拉、多行輸入框、可編輯區：自己要用方向鍵、空白鍵、Enter，點了也要拿到焦點 */
const FORM_FIELD_SELECTOR = 'input, select, textarea, [contenteditable]:not([contenteditable="false"])';

/**
 * app-menu-item 設了 keepMenuOpen 時，內層按鈕帶的屬性。動作選單在點擊剛傳進外框時讀它（見 action-menu 的 _clickSnapshot）：
 * 按了以後這一項可能已經被拿掉（例如「重試」把選單變回載入中），之後就查不到了
 */
export const KEEP_MENU_OPEN_ATTR = 'data-menu-keep-open';

/** 選單外框裡的選單項目，依畫面順序 */
export function menuItemsIn(host: HTMLElement): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR));
}

/** 打開選單時焦點先停的項目：已選中（aria-checked="true"）的單選項，沒有就第一項 */
export function initialMenuItem(items: HTMLElement[]): HTMLElement | null {
  return items.find((el) => el.getAttribute('aria-checked') === 'true') ?? items[0] ?? null;
}

/**
 * 在選單原本所在的外層元素認觸發鈕（Safari 用滑鼠點按鈕，按鈕不會取得焦點，要靠這個認）：
 * 外層本身就是會打開選單的按鈕，就是外層；否則用外層裡標著 aria-expanded="true" 的選單按鈕。
 * 標著的有好幾顆時（例如同一個外層裡另一個選單也開著），取包含 hint（打開前有焦點的元素）的那顆，
 * 沒有一顆包含它就不認。只有一顆、但 hint 在外層裡別的地方（不是包著它的外框）時也不認：
 * 標著的是別的選單的觸發鈕（例如上一層的浮層一直開著），打開這個選單的是 hint。認不出來回 null。
 * hint 是 body、外層外面的元素，或包著標著那顆的外框時（Safari 點原生按鈕不給焦點）分不出來，還是認那顆；
 * 打開這個選單的按鈕照規格標了 aria-expanded，就會變成好幾顆標著，不會認錯。
 * 外層裡只有一顆選單按鈕、但沒標 aria-expanded="true" 時也不認：用鍵盤快捷鍵、右鍵打開的選單，那顆可能跟它無關。
 * 要在選單開著時呼叫：關閉的過程中，觸發鈕的 aria-expanded 可能已經先變回 false。
 */
export function expandedMenuTrigger(scope: HTMLElement | null, hint: Element | null = null): HTMLElement | null {
  if (!scope || !scope.isConnected) return null;
  if (scope.matches(MENU_TRIGGER_SELECTOR)) return scope;
  const found = Array.from(scope.querySelectorAll<HTMLElement>(EXPANDED_MENU_TRIGGER_SELECTOR));
  const owner = found.find((el) => !!hint && el.contains(hint));
  if (owner) return owner;
  if (found.length !== 1) return null;
  // 包著它的外框不算別的地方：Safari 點按鈕時，焦點會停在外面點得到焦點的那層（例如加了 tabindex="-1" 的
  // role="gridcell" 格子、tabindex="-1" 的卡片），沒有這層就回到 body
  const elsewhere = !!hint && scope.contains(hint) && !hint.contains(found[0]);
  return elsewhere ? null : found[0];
}

/** 按到的是不是會由瀏覽器自己處理焦點的元素（見 INTERACTIVE_SELECTOR） */
export function isInteractiveTarget(target: Element | null): boolean {
  return !!target?.closest(INTERACTIVE_SELECTOR);
}

/** 事件發生在表單欄位上（見 FORM_FIELD_SELECTOR） */
export function isFormFieldTarget(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest(FORM_FIELD_SELECTOR);
}

/**
 * 選單裡用鍵盤移到的那一項掛這個屬性（由 app-action-menu 管）：選單項目、選單裡的 ghost 按鈕只在有它時塗滿鍵盤焦點的底色。
 * 不看 :focus-visible：Safari 用滑鼠點開選單時，程式放到第一項的焦點也算 :focus-visible，第一項會整塊塗色
 * （2026-12-14 使用者選選項 A：只有最後一次操作是鍵盤時，焦點所在的那一項才塗色）
 */
export const KEYBOARD_FOCUS_ATTR = 'data-kb-focus';

/**
 * 最後一次操作是鍵盤時，app-action-menu 在選單的每個選項上掛這個屬性：選項的「滑過」不塗色，
 * 滑鼠停在 B 上、改按方向鍵移到 C 時只有 C 有底色（2026-12-14 使用者選選項 A：選單裡永遠只有一列有底色）
 */
export const KEYBOARD_MODE_ATTR = 'data-kb-mode';

/** 最後一次操作是鍵盤還是滑鼠（手指也算 pointer）；還沒有任何操作時是 null */
let lastInput: 'keyboard' | 'pointer' | null = null;
/** 上一次看到滑鼠的位置（移動或按下）；還沒看過是 null */
let lastPointerAt: { x: number; y: number } | null = null;
/** 最近一個「滑鼠真的動了」的 pointermove 事件 */
let lastRealPointerMove: Event | null = null;

/** 最後一次按下或移動的指標種類（mouse、touch、pen）；還沒有任何指標操作時是 null */
let lastPointer: string | null = null;

/** 最後一次操作是鍵盤還是滑鼠 */
export function lastInputModality(): 'keyboard' | 'pointer' | null {
  return lastInput;
}

/**
 * 焦點正從別的視窗、分頁回來：頁面失去視窗焦點（Cmd+Tab、Ctrl+Tab 切走）之後，還沒有按過鍵、按過滑鼠。
 * 切回來時瀏覽器把焦點還給原本的元素，這次拿到焦點不是使用者移過來的（2026-12-28 第二輪審查 N3）。
 * 代價：從網址列、外層頁面按 Tab 進到這一頁時，頁面先收到視窗 focus，Tab 那一下沒送進頁面，事件上跟「焦點被還回來」分不出來，
 * 第一個停到的元素照「切走前的狀態」處理（沒有提示），之後再按 Tab 就照常（2026-12-28 第三輪審查 1）
 */
export function returningFromAnotherWindow(): boolean {
  return leftWindow;
}

/**
 * 最後一次按下、或真的移動的指標是什麼：mouse、touch（手指）、pen（觸控筆）。
 * 手指點過之後 :hover 會黏在最後點的地方，要靠這個分出「滑鼠停在上面」與「手指點過」
 */
export function lastPointerType(): string | null {
  return lastPointer;
}

/**
 * 這個 pointermove 是不是滑鼠真的動了：位置跟上一次看到的不一樣才算。
 * 捲動清單時滑鼠停著不動，瀏覽器還是會補發移動事件（同一個位置）；還沒看過滑鼠在哪裡時，第一個移動事件也不算（同 app-result-list）。
 * 手指不算：觸控沒有「滑過」
 */
export function isRealPointerMove(event: Event): boolean {
  return event === lastRealPointerMove;
}

/*
 * 記住最後一次操作是鍵盤還是滑鼠、滑鼠在哪裡。
 * 這支檔案一載入就開始聽，不能等選項建立：打開選單的那一下（在觸發鈕上按 Enter、按快捷鍵）發生時，
 * 選單和選項都還不存在，等選項建立才聽就漏掉，頁面載入後第一次用鍵盤打開選單會看不到說明（2026-11-12 三瀏覽器實測）。
 * 在 document 的捕獲階段聽，比選單、頁面自己的處理早一步；整個頁面共用一份，一直留著。
 * 監聽加在 zone.js 的根 zone（Angular 的 zone 外面）：這支檔案若在延遲載入的區塊裡、於 Angular 的 zone 內載入，
 * 每按一次鍵盤、每動一下滑鼠都會多跑一次畫面更新
 */
/**
 * 切視窗、切分頁會單獨按下的修飾鍵（Cmd+Tab、Alt+Tab、Ctrl+Tab）。Shift 另外處理：單按 Shift 一直被當成「改用鍵盤」
 * （Shift+Tab 本來就是鍵盤，測試與範例網站檢查也用它切到鍵盤），只有跟這些鍵一起按（Ctrl+Shift+Tab、Cmd+Shift+[）時不算
 */
const MODIFIER_KEYS = new Set(['Meta', 'Alt', 'Control', 'OS', 'AltGraph', 'Hyper', 'Super', 'Fn', 'FnLock']);

/** Shift 按著、還沒放開也還沒按別的鍵時，按 Shift 之前記的是什麼（undefined＝沒有這樣的 Shift） */
let beforeShift: 'keyboard' | 'pointer' | null | undefined;
/** 頁面失去視窗焦點後，還沒按過鍵、按過滑鼠（見 returningFromAnotherWindow） */
let leftWindow = false;

if (typeof document !== 'undefined') {
  const listen = (): void => {
    // 只按修飾鍵不算：Cmd+Tab、Alt+Tab 切視窗時頁面只收到修飾鍵，切回來焦點回到原本的元素，
    // 算成鍵盤的話，用滑鼠點過的按鈕會跳出「用鍵盤移到時」才有的提示（2026-12-28 審查 2）。Cmd+C 這類組合鍵另一個鍵照算
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Shift') {
        // 先按著 Ctrl、Cmd、Option 再按 Shift：切分頁、切視窗的組合，不算
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (beforeShift === undefined) beforeShift = lastInput;
        lastInput = 'keyboard';
        return;
      }
      if (MODIFIER_KEYS.has(e.key)) {
        // 先按 Shift 再按 Ctrl、Cmd、Option：同一個組合換了順序按，剛才的 Shift 也不算（2026-12-28 第二輪審查 N1）
        if (e.shiftKey && beforeShift !== undefined) lastInput = beforeShift;
        beforeShift = undefined;
        return;
      }
      beforeShift = undefined;
      leftWindow = false;
      lastInput = 'keyboard';
    }, true);
    document.addEventListener('keyup', (e) => { if (e.key === 'Shift') beforeShift = undefined; }, true);
    // 只看視窗本身的 blur（元素的 blur 不冒泡，target 不會是 window）
    window.addEventListener('blur', (e) => { if (e.target === window) leftWindow = true; });
    document.addEventListener('pointerdown', (e) => {
      beforeShift = undefined;
      leftWindow = false;
      lastInput = 'pointer';
      lastPointer = e.pointerType;
      lastPointerAt = { x: e.clientX, y: e.clientY };
    }, true);
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const prev = lastPointerAt;
      if (prev && prev.x === e.clientX && prev.y === e.clientY) return;
      lastPointerAt = { x: e.clientX, y: e.clientY };
      if (!prev) return;
      lastInput = 'pointer';
      lastPointer = e.pointerType;
      lastRealPointerMove = e;
    }, { capture: true, passive: true });
  };
  const zone = (globalThis as { Zone?: { root: { run(fn: () => void): void } } }).Zone;
  if (zone) zone.root.run(listen);
  else listen();
}
