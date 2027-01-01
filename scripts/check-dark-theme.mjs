// 深色模式：在範例網站上把主題切成深色，用瀏覽器實際算出來的顏色量對比。
//
// 為什麼要量畫面：本體的 scripts/dark-theme.test.mjs 只驗 token 兩兩配對，不知道元件實際拿哪個 token 配哪個。
// 已經改用深淺兩套色值的元件列在 CASES；之後每改一批就加進來。
//
// 文字要 4.5:1（WCAG 1.4.3），圖示與狀態點要 3:1（1.4.11）。停用狀態不要求，不量。
// icon-btn、button 另外用真的滑鼠量滑過、按下；button 的單行、雙行都量，平常的框線也量（3:1）。
// 另外驗：data-theme="auto" 跟著電腦、列印一律淺色、按鈕字色不跟外層改寫的 --text/body 變。
// 例外只有 KNOWN 列的：印出來、不擋；其中有過門檻的要拿掉，所以過了反而會紅。
//
// 用法：node scripts/check-dark-theme.mjs [storybook-static 目錄]
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { EXPECTED, serve, parse, hex, over, effectiveBg, contrast, hoverOn, pressOn } from './check-button-colors.mjs';

/** [範例, 選擇器, 門檻, 至少要量到幾個]。至少 1：寫 0 的話，範例改名或選擇器打錯也不會發現 */
export const CASES = [
  ['label--all-colors', '.label__text', 4.5, 20],
  ['label--icons-and-numbers', '.label__icon', 3, 7],
  ['label--icons-and-numbers', '.label__number-badge', 4.5, 3],
  ['label--number-on-solid', '.label__number-badge', 4.5, 22],
  // 圓形跟標籤底色。沒列到的八種是已知限制（見 label.component.scss）：反白後淺色的數字不到 4.5，所以圓形維持深灰
  ['label--number-on-solid', 'app-label:is([data-color="Salmon90"], [data-color="Grey80"], [data-color="Error"], [data-color="Purple"], [data-color="Grey25"], [data-color="Grey16"], [data-color="White"], [data-color="Green"], [data-color="Red"], [data-color="GreenOutline"], [data-color^="Kanban"]:not([data-color="KanbanDealClosed"])) .label__number-badge', 3, 14, 'fill'],
  ['label--default', '.label__text', 4.5, 1],
  ['badge--count-rules', '.ds-badge--number', 4.5, 1],
  ['divider--with-label', '.divider__badge', 4.5, 1],
  ['status-dot--legend', '.ds-status-dot', 3, 6],
  ['status-dot--on-selected-row', '.ds-status-dot', 3, 1],
  // ── 資料表格 ──
  ['data-table--cells', '.dt-text', 4.5, 15],
  ['data-table--cells', '.dt-sub', 4.5, 3],
  ['data-table--cells', '.dt-th .ds-sort-header, .dt-th:not(:has(button))', 4.5, 5],
  ['data-table--cells', '.dt-cell .app-icon, .dt-cell app-icon', 3, 3],
  ['data-table--selection', '.dt-row--chosen .dt-text', 4.5, 10],
  ['data-table--selection', '.dt-row--chosen .dt-sub', 4.5, 2],
  ['data-table--selection', '.dt-batch__count', 4.5, 1],
  // ── 表單元件 ──（第五欄：量什麼。不寫是文字色；placeholder 是提示字；border 是框線配外面的底，underline 是只有底線的；fill 是底色配外面的底）
  ['input--all-states', 'app-input input:not(:disabled)', 4.5, 2, 'placeholder'],
  ['input--all-states', '.input-box:not(:has(input:disabled))', 3, 2, 'border'],
  ['textarea--all-states', '.textarea-box:not(:has(textarea:disabled))', 3, 4, 'border'],
  ['number-input--all-states', '.number-input-box:not(:has(input:disabled))', 3, 1, 'border'],
  ['select--interactive', '.select-box', 3, 1, 'border'],
  ['autocomplete--all-sizes', '.autocomplete-box', 3, 3, 'border'],
  ['search-field--default', '.search-field', 3, 1, 'border'],
  ['date-picker--error-state', '.dp-trigger__text', 4.5, 1],
  ['textarea--all-states', 'app-textarea textarea:not(:disabled)', 4.5, 4, 'placeholder'],
  ['number-input--all-states', 'app-number-input input:not(:disabled)', 4.5, 3, 'placeholder'],
  ['autocomplete--all-sizes', 'app-autocomplete input', 4.5, 3, 'placeholder'],
  ['search-field--toolbar', 'app-search-field input', 4.5, 1, 'placeholder'],
  ['search-field--in-dialog', '.search-field--embedded', 3, 1, 'underline'],
  ['field--with-input', '.field-label', 4.5, 1],
  ['checkbox--all-states', '.checkbox__icon', 3, 3],
  ['checkbox--tones', '.checkbox--neutral .checkbox__icon', 3, 3],
  ['checkbox--tones', '.checkbox__label', 4.5, 6],
  ['upload-dropzone--default', '.upload-dropzone p', 4.5, 2],
  ['upload-dropzone--default', '.upload-dropzone', 3, 1, 'border'],
  ['option-card--all-states', '.option-card:not(.option-card--disabled) .option-card__label', 4.5, 2],
  ['option-card--all-states', '.option-card--selected', 3, 1, 'border'],
  ['toggle--all-states', '.toggle-btn:not(.toggle-btn--disabled)', 3, 2, 'fill'],
  ['radio-chip--selected', '.chip', 4.5, 4],
  ['input--in-field', '.input-wrap--readonly .input-box', 3, 1, 'border'],
  ['input--in-field', '.input-wrap--readonly input', 4.5, 1],
  ['cell-btn--all-states', '.cell-btn:not(:disabled)', 4.5, 2],
  ['cell-btn--all-states', 'app-cell-btn + span', 4.5, 3],
  ['cell-btn--month-grid', '#storybook-root p', 4.5, 1],
  ['inline-edit--default', '.inline-edit__text', 4.5, 1],
  ['inline-edit--empty-and-disabled', '.inline-edit__text--placeholder', 4.5, 1],
  // ── 選單與彈出層 ──
  ['menu-item--state-colors', '.mi:not(.mi--disabled) .mi__label', 4.5, 4],
  ['menu-item--state-colors', '.mi:not(.mi--disabled) .mi__desc', 4.5, 2],
  ['menu-item--state-colors', '.btn:not(:disabled) .btn__text', 4.5, 3],
  ['menu-item--state-colors', '.btn:not(:disabled) .btn__desc', 4.5, 1],
  ['action-menu--danger-actions', '.mi app-icon svg', 3, 3],
  ['action-menu--panel', '.field-label', 4.5, 2],
  ['result-list--groups', '.rl__label', 4.5, 4],
  ['result-list--groups', '.rl__desc', 4.5, 4],
  ['result-list--groups', '.rl__group-label', 4.5, 2],
  ['dialog--normal-open', '.dialog-header-title', 4.5, 1],
  ['dialog--normal-open', '.dialog-content', 4.5, 1],
  ['modal-shell--default', '.modal-card p', 4.5, 1],
  ['modal-shell--default', '.modal-close-btn svg', 3, 1],
  ['drawer-shell--default', '.drawer-panel button', 4.5, 2],
  ['keyboard-help--global-only', '.kh-title', 4.5, 1],
  ['keyboard-help--global-only', '.kh-group-label', 4.5, 1],
  ['keyboard-help--global-only', '.kh-item-desc', 4.5, 2],
  ['keyboard-help--global-only', '.kh-kbd', 4.5, 3],
  ['tooltips--all-styles', '.tooltip__text', 4.5, 3],
  // ── 頁籤、導覽、清單、步驟條 ──（選中、目前頁的底色跟外面比，看得出是哪一個）
  ['tabs--default', '.tabs__tab:not(.tabs__tab--disabled) .tabs__label', 4.5, 3],
  ['tabs--with-status', '.tabs__status', 3, 2],
  ['tabs--pill', '.tabs__tab:not(.tabs__tab--disabled) .tabs__label', 4.5, 3],
  ['tabs--pill', '.tabs__tab--selected', 3, 1, 'fill'],
  ['tabs--pill-with-tags', '.label__text', 4.5, 4],
  ...['form-type', 'form-primary', 'form-neutral', 'round-type', 'view-type'].flatMap((n) => [
    [`button-group--${n}`, '.btn-group__item', 4.5, 2],
    [`button-group--${n}`, '.btn-group__item.is-selected', 3, 1, 'fill'],
  ]),
  ['button-group--view-icon-only', '.btn-group__item', 3, 3],
  ['button-group--view-icon-only', '.btn-group__item.is-selected', 3, 1, 'fill'],
  ['button-group--form-type', '.btn-group--form', 3, 1, 'border'],
  ['side-nav--expanded', '.side-nav__heading', 4.5, 3],
  ['side-nav--expanded', '.side-nav__label', 4.5, 6],
  ['side-nav--rail', '.side-nav__item svg', 3, 4],
  ['breadcrumb--with-switch', '.breadcrumb__label', 4.5, 2],
  ['breadcrumb--with-switch', '.breadcrumb__caret', 3, 1],
  ['collapsible--appearances', '.collapsible__title', 4.5, 5],
  ['collapsible--appearances', '.collapsible__trigger *', 4.5, 10],
  ['collapsible--appearances', '.collapsible__chevron', 3, 5],
  ['stepper--default', '.step-number', 4.5, 3],
  ['stepper--default', '.step-label', 4.5, 5],
  ['stepper--nav-with-statuses', '.sn-section-label', 4.5, 1],
  ['stepper--nav-with-statuses', '.sn-pill:not(.sn-pill--locked) .sn-pill-label', 4.5, 4],
  ['stepper--nav-with-statuses', '.sn-pill-num:not(.sn-pill-num--locked):not(.sn-pill-num--complete)', 4.5, 3],
  ['stepper--nav-with-statuses', '.sn-pill--active', 3, 1, 'fill'],
  ['stepper--nav-with-statuses', '.sn-sub-label', 4.5, 8],
  ['stepper--nav-with-statuses', '.sn-sub-dot', 3, 8, 'border'],
  ['inline-confirm--error-state', '.inline-confirm__label', 4.5, 1],
  ['inline-confirm--error-state', '.inline-confirm__icon-required', 4.5, 1],
  ['inline-confirm--error-state', '.inline-confirm', 3, 1, 'border'],
  ['inline-confirm--required-premise', '.inline-confirm__description', 4.5, 1],
  ['number-list--all-actions', '.nl-label, .nl-text, .nl-number1, .nl-number2', 4.5, 4],
  ['number-list--all-actions', '.nl-action-btn', 4.5, 4],
  ['list--with-children', '.item-badge', 4.5, 1],
  ['list--with-children', '.list-title, .list-value', 4.5, 2],
  ['list--hover-status', '.list-title, .list-value', 4.5, 2],
  ['list-tag--all-badges', '.list-tag__badge', 4.5, 3],
  ['list-tag--all-badges', '.list-tag__text', 4.5, 1],
  ['sort-header--default', '.ds-sort-header__label', 4.5, 1],
  ['sort-header--ascending', '.ds-sort-header__label', 4.5, 1],
  ['progress-bar--default', '.ds-progress__fill', 3, 1, 'fill'],
  ['process-modal--running-open', '.process-modal__text', 4.5, 1],
  ['process-modal--congratulation-open', '.process-modal__text', 4.5, 1],
  // ── 編輯器、文件預覽、看板縮圖、提示訊息 ──
  ['rich-text-editor--default', '.rte__body', 3, 1, 'border'],
  ['rich-text-editor--default', '.ProseMirror h3, .ProseMirror p', 4.5, 3],
  ['rich-text-editor--default', '.rte__toolbar svg', 3, 8],
  ['rich-text-editor--table-structure-editing', '.ProseMirror th, .ProseMirror td', 4.5, 6],
  ['template-editor--default', '.te-box', 3, 1, 'border'],
  ['template-editor--default', '.te-field', 4.5, 1],
  ['template-editor--default', '.tpl', 4.5, 2],
  ['template-editor--error-state', '.te-box', 3, 1, 'border'],
  ['doc-preview--pdf-error', '.doc-preview-error-card span', 4.5, 1],
  ['doc-preview--default', '.doc-preview-nav button:not(:disabled) svg', 3, 2],
  ['kanban-minimap--default', '.minimap--visible', 3, 1, 'border'],
  ['kanban-minimap--default', '.minimap-viewport', 3, 1, 'border'],
  ['po-process--all-statuses', '.po-process__text', 4.5, 4],
  ['process-toast--action-types', '.toast__action', 4.5, 4],
  ['process-toast--action-types', '.toast--loading, .toast--running', 4.5, 1],
  ['channel-icon--states', '.ds-channel-icon', 3, 6],
];
/** 滑鼠狀態：[範例, 說明, 滑鼠移到哪個元素, 狀態, 先做什麼, 量哪些 [選擇器, 門檻, 量什麼]]。狀態 hover、press 用真的滑鼠，focus 用鍵盤的 Tab。
 *  先做什麼：不寫是直接量，填選擇器是先點它。每一格都要量到，沒量到會紅 */
export const STATE_CASES = [
  ['input--default', 'input 空的', '.input-box', 'hover', null, [['.input-box', 3, 'border']]],
  ['date-picker--default', 'date-picker 空的', '.dp-trigger', 'rest', null, [['.dp-trigger', 3, 'border'], ['.dp-trigger__text', 4.5]]],
  ['date-picker--default', 'date-picker 空的', '.dp-trigger', 'hover', null, [['.dp-trigger', 3, 'border']]],
  ['date-picker--default', 'date-picker 打開', '.dp-trigger', 'rest', '.dp-trigger', [['.dp-trigger--open', 3, 'border'], ['.dp-trigger--open', 3, 'outline']]],
  ['cell-btn--all-states', 'cell-btn', '.cell-btn:not(.cell-btn--selected):not(:disabled)', 'hover', null, [['.cell-btn:hover', 4.5]]],
  ['cell-btn--all-states', 'cell-btn', '.cell-btn:not(.cell-btn--selected):not(:disabled)', 'press', null, [['.cell-btn:active', 4.5]]],
  ['checkbox--all-states', 'checkbox', '.checkbox:not(:disabled)', 'hover', null, [['.checkbox:hover .checkbox__icon', 3], ['.checkbox:hover', 3, 'border']]],
  ['checkbox--all-states', 'checkbox 勾選', '.checkbox--on:not(:disabled)', 'hover', null, [['.checkbox--on:hover .checkbox__icon', 3]]],
  ['checkbox--tones', 'checkbox 中性灰', '.checkbox--neutral.checkbox--on', 'hover', null, [['.checkbox--neutral.checkbox--on:hover .checkbox__icon', 3]]],
  ['option-card--all-states', 'option-card', '.option-card:not(.option-card--selected):not(.option-card--disabled)', 'hover', null, [['.option-card:hover .option-card__label', 4.5], ['.option-card:hover .option-card__desc', 4.5]]],
  ['option-card--all-states', 'option-card 選中', '.option-card--selected', 'hover', null, [['.option-card:hover .option-card__label', 4.5], ['.option-card:hover .option-card__desc', 4.5], ['.option-card:hover', 3, 'border']]],
  ['upload-dropzone--default', 'upload-dropzone', '.upload-dropzone', 'hover', null, [['.upload-dropzone:hover', 3, 'border'], ['.upload-dropzone:hover', 3, 'edge'], ['.upload-dropzone:hover p', 4.5]]],
  ['radio-chip--with-cancel', 'radio-chip 取消鈕', '.chip', 'rest', '.chip', [['.chip__cancel app-icon', 3]]],
  ['radio-chip--with-cancel', 'radio-chip 取消鈕', '.chip__cancel', 'hover', '.chip', [['.chip__cancel:hover app-icon', 3]]],
  ['inline-edit--default', 'inline-edit', '.inline-edit__display', 'hover', null, [['.inline-edit__display:hover', 3, 'border'], ['.inline-edit__display:hover .inline-edit__text', 4.5]]],
  ['inline-edit--default', 'inline-edit', '.inline-edit__display', 'focus', null, [['.inline-edit__display:focus-visible', 3, 'border'], ['.inline-edit__display:focus-visible .inline-edit__text', 4.5]]],
  ['inline-edit--empty-and-disabled', 'inline-edit 沒有值', '.inline-edit__display:not(:disabled)', 'hover', null, [['.inline-edit__display:hover .inline-edit__text--placeholder', 4.5]]],
  // 危險選項滑過：整列的底要跟面板分得開（按下只在按住的當下出現，不量）
  ['menu-item--state-colors', 'menu-item danger 整列的底', '[data-case="danger"] .mi', 'hover', null, [['[data-case="danger"] .mi:hover', 3, 'fill']]],
  ['menu-item--state-colors', '選單裡的 ghost-danger 整列的底', '[data-case="ghost-danger"] .btn', 'hover', null, [['[data-case="ghost-danger"] .btn:hover', 3, 'fill']]],
  ...['hover', 'press'].flatMap((state) => [
    ...['item', 'desc', 'danger', 'selected'].map((c) => ['menu-item--state-colors', `menu-item ${c}`, `[data-case="${c}"] .mi`, state, null, [[`[data-case="${c}"] .mi *:not(:empty):is(.mi__label, .mi__desc)`, 4.5]]]),
    ...['ghost-primary', 'ghost-neutral', 'ghost-danger'].map((c) => ['menu-item--state-colors', `選單裡的 ${c}`, `[data-case="${c}"] .btn`, state, null, [[`[data-case="${c}"] .btn__text`, 4.5]]]),
    ['result-list--groups', 'result-list', '.rl__option', state, null, [[`.rl__option--active:${state === 'hover' ? 'hover' : 'active'} :is(.rl__label, .rl__desc)`, 4.5]]],
    ['select--interactive', '下拉選單的選項', '.panel-option:not(:disabled)', state, '.select-box', [[`.panel-option:${state === 'hover' ? 'hover' : 'active'} .panel-option__label`, 4.5]]],
    ['modal-shell--default', '關閉鈕', '.modal-close-btn', state, null, [['.modal-close-btn svg', 3]]],
  ]),
  ['select--interactive', '下拉選單的選項', '.panel-option:not(:disabled)', 'rest', '.select-box', [['.panel-option:not(:disabled) .panel-option__label', 4.5]]],
  ['select--with-status', '下拉選單的狀態標記', '.panel-status', 'rest', '.select-box', [['.panel-status', 3]]],
  ['autocomplete--all-sizes', '自動完成的選項', '.autocomplete-option:not(:disabled)', 'rest', 'app-autocomplete input', [['.autocomplete-option:not(:disabled)', 4.5]]],
  ...['hover', 'press'].map((state) => ['autocomplete--all-sizes', '自動完成的選項', '.autocomplete-option:not(:disabled)', state, 'app-autocomplete input', [[`.autocomplete-option:${state === 'hover' ? 'hover' : 'active'}`, 4.5]]]),
  // 滑鼠停著、改用鍵盤移到別項：滑鼠下的那顆換回平常的樣子
  ...[['ghost-primary', '.btn__text'], ['ghost-neutral', '.btn__text'], ['ghost-neutral', '.btn__desc'], ['ghost-danger', '.btn__text']].map(([c, t]) => ['menu-item--state-colors', `選單裡的 ${c}`, `[data-case="${c}"] .btn`, 'kb', null, [[`[data-case="${c}"] .btn[data-kb-mode]:hover:not([data-kb-focus]) ${t}`, 4.5]]]),
  ...['warning', 'grey'].map((c) => ['tooltip-directive--styles', `滑過才出現的提示框 ${c}`, `[appTooltipStyle="${c}"]`, 'hover', null, [[`.tooltip__text--${c}`, 4.5]]]),
  ...['hover', 'press'].flatMap((state) => [
    ['tabs--default', '頁籤', '.tabs__tab:not(.tabs__tab--selected)', state, null, [['.tabs__tab:not(.tabs__tab--selected) .tabs__label', 4.5]]],
    ['tabs--pill', '膠囊頁籤', '.tabs__tab:not(.tabs__tab--selected):not(.tabs__tab--disabled)', state, null, [['.tabs__tab:not(.tabs__tab--disabled) .tabs__label', 4.5]]],
    ...['form-type', 'form-primary', 'form-neutral', 'round-type', 'view-type'].map((n) => [`button-group--${n}`, `按鈕群組 ${n}`, '.btn-group__item:not(.is-selected)', state, null, [['.btn-group__item', 4.5]]]),
    // 選中的底滑過、按下時也要跟外面分得開
    ['button-group--view-with-menu', '按鈕群組 有選單的選中項', '.btn-group__item.is-menu-trigger', state, null, [['.btn-group__item.is-menu-trigger', 4.5], ['.btn-group__item.is-menu-trigger', 3, 'fill']]],
    ['inline-confirm--optional-review', '確認列 選填 沒勾', '.inline-confirm__check', state, null, [['.inline-confirm__check', 4.5], ['.inline-confirm__optional-hint', 4.5]]],
    ['inline-confirm--optional-review', '確認列 選填 勾了', '.inline-confirm__check', state, '.inline-confirm__check', [['.inline-confirm__check--on', 4.5], ['.inline-confirm__check--on .inline-confirm__optional-hint', 4.5]]],
    ['side-nav--expanded', '側邊導覽', '.side-nav__item:not(.side-nav__item--current)', state, null, [['.side-nav__label', 4.5]]],
    ['side-nav--expanded', '側邊導覽 目前頁', '.side-nav__item--current', state, null, [['.side-nav__item--current .side-nav__label', 4.5]]],
    ['side-nav--rail', '側邊導覽 只有圖示', '.side-nav__item:not(.side-nav__item--current)', state, null, [['.side-nav__item svg', 3]]],
    ['breadcrumb--with-switch', '麵包屑 切換鈕', '.breadcrumb__switch', state, null, [['.breadcrumb__switch .breadcrumb__label', 4.5]]],
    ['breadcrumb--with-switch', '麵包屑 前面的節', '.breadcrumb__link', state, null, [['.breadcrumb__link .breadcrumb__label', 4.5]]],
    ...['section', 'card', 'accent'].map((n) => ['collapsible--appearances', `收合區塊 ${n}`, `.collapsible--${n} .collapsible__trigger`, state, null, [[`.collapsible--${n} .collapsible__title`, 4.5], [`.collapsible--${n} .collapsible__chevron`, 3]]]),
    ['stepper--nav-with-statuses', '步驟導覽', '.sn-pill:not(.sn-pill--active):not(.sn-pill--locked):not(:has(.sn-pill-num--complete))', state, null, [['.sn-pill:not(.sn-pill--locked) .sn-pill-label', 4.5]]],
    ['stepper--nav-with-statuses', '步驟導覽 目前的', '.sn-pill--active', state, null, [['.sn-pill--active .sn-pill-label', 4.5], ['.sn-pill--active', 3, 'fill']]],
    ['stepper--nav-with-statuses', '步驟導覽 子項', '.ds-collapse--expanded .sn-sub-item:not(.sn-sub-item--active)', state, null, [['.ds-collapse--expanded .sn-sub-label', 4.5]]],
    ['inline-confirm--required-premise', '確認列', '.inline-confirm__check', state, null, [['.inline-confirm__label', 4.5], ['.inline-confirm__description', 4.5]]],
    ...['grey', 'red'].map((n) => ['number-list--all-actions', `編號清單 ${n} 按鈕`, `.nl-action-btn--${n}`, state, null, [[`.nl-action-btn--${n}`, 4.5]]]),
    ['number-list--default', '編號清單 整列', '.nl-row', state, null, [['.nl-text', 4.5]]],
    ['number-list--grey-background', '編號清單 灰底整列', '.nl-row', state, null, [['.nl-text', 4.5]]],
    ['data-table--cells', '資料表格 整列', '.dt-row', state, null, [['.dt-row:hover .dt-text', 4.5], ['.dt-row:hover .dt-sub', 4.5]]],
    ['sort-header--default', '排序標題', '.ds-sort-header', state, null, [['.ds-sort-header__label', 4.5]]],
  ]),
  ['tabs--default', '頁籤', '.tabs__tab', 'focus', null, [['.tabs__tab:focus-visible', 3, 'outline']]],
  ['rich-text-editor--default', '編輯器 輸入中', '.ProseMirror', 'rest', '.ProseMirror', [['.rte__body:focus-within', 3, 'border']]],
  ['rich-text-editor--table-structure-editing', '編輯器 表格的把手', '.ProseMirror td', 'hover', null, [['.grip svg', 3]]],
  // 滑過的底跟選單的底分得開就好（1.1），不是框線，不用到 3
  ...[['刪除', '.grip-item--danger'], ['一般', '.grip-item:not(.grip-item--danger)']].map(([n, sel]) => ['rich-text-editor--table-structure-editing', `編輯器 表格選單 ${n}`, sel, 'hover', ['.ProseMirror td', '.grip'], [[`${sel}:hover .grip-item__label`, 4.5], [`${sel}:hover svg`, 3], [`${sel}:hover`, 1.1, 'fill']]]),
  ['rich-text-editor--table-structure-editing', '編輯器 表格選單 刪除', '.grip-item--danger', 'rest', ['.ProseMirror td', '.grip'], [['.grip-item--danger .grip-item__label', 4.5]]],
  ['rich-text-editor--empty', '編輯器 空的', '.ProseMirror', 'rest', null, [['.ProseMirror p.is-editor-empty', 4.5, 'before']]],
  ['template-editor--error-state&args=errorMessage:', '範本編輯器 空的', '.te-box', 'rest', null, [['.te-wrap:not(.te-wrap--error):not(.te-wrap--actived) .te-box', 3, 'border'], ['.te-field:empty', 4.5, 'before']]],
  ['template-editor--default', '變數面板 搜尋欄輸入中', '.tvp-search', 'rest', ['.tvp-trigger', '.tvp-search'], [['.tvp-search:focus', 3, 'outline']]],
  ['template-editor--default', '範本編輯器', '.te-box', 'hover', null, [['.te-box', 3, 'border']]],
  ['template-editor--select-chip', '範本編輯器 下拉標籤', '.tpl--select', 'hover', null, [['.tpl--select:hover', 4.5]]],
  ...['hover', 'press'].flatMap((state) => [
    ['template-editor--default', '變數面板', '.tvp-chip', state, '.tvp-trigger', [['.tvp-chip__label', 4.5], ['.tvp-chip__key', 4.5]]],
    ['process-toast--action-types', '處理中訊息的按鈕', ':is(.toast--loading, .toast--running) .toast__action', state, null, [[':is(.toast--loading, .toast--running) .toast__action', 4.5]]],
  ]),
  ['template-editor--default', '變數面板的搜尋欄', '.tvp-search', 'rest', '.tvp-trigger', [['.tvp-search', 3, 'border'], ['.tvp-search', 4.5, 'placeholder'], ['.tvp-group__label', 4.5]]],
  ['tabs--pill', '膠囊頁籤', '.tabs__tab', 'focus', null, [['.tabs__tab:focus-visible', 3, 'inline-outline']]],
  // 選中、綠底上的白框：畫在裡面，跟自己的底比
  // 第一個標籤是全圓角時，選中的焦點框畫在頁籤外面、托盤上
  ['tabs--pill-with-prefix', '膠囊頁籤 前置標籤', '.tabs__tab--selected', 'focus', null, [['.tabs__tab--selected:focus-visible', 3, 'outline']]],
  ...['form-type', 'form-primary', 'form-neutral', 'round-type', 'view-type', 'view-with-menu'].map((n) => [`button-group--${n}`, `按鈕群組 ${n} 選中`, '.btn-group__item.is-selected', 'focus', null, [['.btn-group__item.is-selected:focus-visible', 3, 'inline-outline']]]),
  ['side-nav--expanded', '側邊導覽 目前頁', '.side-nav__item--current', 'focus', null, [['.side-nav__item--current:focus-visible', 3, 'inline-outline']]],
  ['collapsible--appearances', '收合區塊 accent', '.collapsible--accent .collapsible__trigger', 'focus', null, [['.collapsible--accent .collapsible__trigger:focus-visible', 3, 'inline-outline']]],
  ['side-nav--expanded', '側邊導覽', '.side-nav__item', 'focus', null, [['.side-nav__item:focus-visible', 3, 'outline']]],
  ['stepper--nav-with-statuses', '步驟導覽', '.sn-pill', 'focus', null, [['.sn-pill:focus-visible', 3, 'outline']]],
  ['menu-item--details', '選項的補充說明', '.mi', 'hover', 'app-button button', [['.am-details__title', 4.5], ['.am-details__list li', 4.5]]],
  ['command-palette--default', '指令面板', '.cp__kbd', 'rest', 'app-button button', [['.cp__kbd', 4.5], ['.cp__hint', 4.5]]],
];
/** 用到共用 mx.dark 的元件：[範例, 元件根層, 變數, 要先點什麼, 再滑過什麼]。
 *  變數深色要跟淺色不同；auto 要跟著電腦；列印一律淺色。元件樣式裡每多一處 mx.dark 就要加進來（下面會對） */
export const DARK_VARS = [
  ['data-table--default', 'app-data-table', ['--dt-ring-color', '--dt-error-text', '--dt-fade']],
  ['button--shortcut-appearances', '.btn', ['--btn-on-neutral', '--btn-filled-neutral', '--btn-filled-neutral-hover', '--btn-filled-neutral-active', '--btn-outlined-neutral-bg', '--btn-ghost-neutral-hover', '--btn-ghost-neutral-active', '--btn-elevated-hover']],
  ['option-card--all-states', '.option-card', ['--option-card-hover', '--option-card-selected']],
  ['upload-dropzone--default', '.upload-dropzone', ['--dropzone-hover']],
  ['check-chip--all-themes', '.chip--transparent', ['--chip-on-text']],
  ['check-chip--all-themes', 'app-check-chip', ['--chip-focus']],
  ['radio-chip--selected', 'app-radio-chip', ['--chip-focus']],
  ['checkbox--all-states', 'app-checkbox', ['--cb-focus']],
  ['toggle--all-states', 'app-toggle', ['--tg-focus']],
  ['radio-chip--with-cancel', '.chip', ['--chip-cancel-hover']],
  ['menu-item--state-colors', '.mi', ['--mi-disabled']],
  ['action-menu--danger-actions', 'app-action-menu', ['--am-panel-bg']],
  ['menu-item--details', '.am-details', ['--am-panel-bg'], 'app-button button', '.mi'],
  ['select--interactive', '.panel', ['--sp-edge', '--sp-thumb'], '.select-box'],
  ['autocomplete--all-sizes', '.autocomplete-panel', ['--ap-edge', '--ap-thumb'], 'app-autocomplete input'],
  ['dialog--normal-open', '.dialog-card', ['--dialog-bg']],
  ['modal-shell--default', '.modal-card--glass', ['--modal-glass-bg']],
  ['drawer-shell--default', '.drawer-panel', ['--drawer-bg']],
  ['tooltips--all-styles', '.tooltip', ['--tt-grey']],
  ['tabs--default', 'app-tabs', ['--tabs-accent', '--tabs-tray', '--tabs-tray-hover', '--tabs-focus', '--tabs-selection-ink']],
  ['button-group--form-type', 'app-button-group', ['--bg-form', '--bg-accent', '--bg-tray', '--bg-tray-hover', '--bg-menu-hover', '--bg-menu-press', '--bg-menu-accent-hover', '--bg-menu-accent-press', '--bg-menu-hover-line', '--bg-menu-press-line']],
  ['inline-confirm--optional-review', 'app-inline-confirm', ['--ic-hint', '--ic-hint-on', '--ic-on-hover', '--ic-on-hover-line', '--ic-focus']],
  ['side-nav--expanded', 'app-side-nav', ['--sn-hover']],
  ['side-nav--with-children', 'app-nav-link-panel', ['--nlp-bg', '--nlp-hover'], '.side-nav__item--current'],
  ['stepper--nav-with-statuses', 'app-stepper', ['--stp-done', '--stp-idle', '--stp-locked', '--stp-on-active', '--stp-dot-edge', '--stp-active-hover', '--stp-active-press', '--stp-active-hover-line', '--stp-active-press-line', '--stp-sub-focus']],
  ['page-skeleton--default', 'app-page-skeleton', ['--pgsk-page']],
  ['carousel-dot--interactive', 'app-carousel-dot', ['--cd-focus']],
  ['rich-text-editor--default', 'app-rich-text-editor', ['--rte-focus']],
  ['rich-text-editor--table-structure-editing', '.grip-item', ['--grip-item-hover', '--grip-danger-hover'], ['.ProseMirror td', '.grip']],
  ['template-editor--default', 'app-template-editor', ['--te-tpl-bg', '--te-tpl-hover', '--te-tpl-text']],
  ['template-editor--default', '.tvp-panel', ['--tvp-bg', '--tvp-hover', '--tvp-press', '--tvp-key', '--tvp-focus'], '.tvp-trigger'],
  ['doc-preview--default', '.doc-preview-overlay', ['--dp-backdrop', '--dp-tray', '--dp-nav', '--dp-nav-line', '--dp-bone', '--dp-shine']],
  ['kanban-minimap--default', '.minimap', ['--mm-edge', '--mm-body', '--mm-body-edge', '--mm-col', '--mm-col-edge', '--mm-card', '--mm-view-edge']],
  ['process-toast--action-types', '.toast', ['--pt-bg', '--pt-hover', '--pt-press', '--pt-press-ink']],
  ['channel-icon--states', 'app-channel-icon', ['--ci-ink']],
  ['breadcrumb--with-switch', 'app-breadcrumb', ['--bc-hover']],
  ['collapsible--appearances', 'app-collapsible', ['--cl-hover']],
  ['number-list--default', 'app-number-list', ['--nl-hover-10', '--nl-hover-20', '--nl-focus']],
  ['tooltip-directive--styles', 'app-tooltip-portal', ['--tt-grey'], '[appTooltipStyle="grey"]', '[appTooltipStyle="grey"]'],
];
/** 浮層的底色深色時要不透明，而且等於這個 token：[範例, 面板, token, 要先點什麼, 再滑過什麼]。
 *  用的時候後面什麼都可能有，半透明的底在範例裡對比夠，換個頁面就不一定 */
export const OPAQUE_CASES = [
  ['action-menu--danger-actions', 'app-action-menu', '--surface/panel'],
  ['menu-item--details', '.am-details', '--surface/panel', 'app-button button', '.mi'],
  ['select--interactive', '.panel', '--surface/panel', '.select-box'],
  ['autocomplete--all-sizes', '.autocomplete-panel', '--surface/panel', 'app-autocomplete input'],
  ['dialog--normal-open', '.dialog-card', '--surface/card'],
  ['modal-shell--default', '.modal-card--glass', '--surface/card'],
  ['drawer-shell--default', '.drawer-panel', '--surface/card'],
  ['process-modal--running-open', '.process-modal-card', '--surface/card'],
  ['side-nav--with-children', 'app-nav-link-panel', '--surface/panel', '.side-nav__item--current'],
  ['tabs--pill', '.tabs--pill', '--surface/panel'],
  ['button-group--round-type', '.btn-group--round', '--surface/panel'],
  ['template-editor--default', '.tvp-panel', '--surface/panel', '.tvp-trigger'],
  ['doc-preview--default', '.doc-preview-nav', '--surface/panel'],
];
/** 彈窗後面的遮罩，一組一組比：第一個蓋上去要比頁面暗，後一個要比前一個更暗 */
export const BACKDROP_CASES = [
  [['modal-shell--default', '.modal-backdrop'], ['modal-shell--dark-backdrop', '.modal-backdrop']],
  [['process-modal--running-open', '.process-modal-overlay']],
  [['doc-preview--default', '.doc-preview-overlay']],
];
/** 載入骨架的閃光條：[範例, 至少幾條]。漸層的每個顏色跟後面的底要看得出來，但不能亮成一片：對比在 SOFT 的範圍裡 */
export const SHIMMER_CASES = [
  ['page-skeleton--default', 20], ['page-skeleton--table', 6], ['page-skeleton--list', 5], ['page-skeleton--cards', 6], ['page-skeleton--text', 3],
  ['action-menu--loading', 1],
];
const SOFT = [1.1, 2.5]; // 淺色是 1.14 到 1.23
/** 欄位填了值、離開後的框線：[範例, 欄位裡的輸入框, 量框線的那一層, 填什麼]。填 null 是打開選第一項 */
export const FILL_CASES = [
  ['input--all-states', 'app-input input:not(:disabled)', '.input-box', '文字'],
  ['textarea--all-states', 'app-textarea textarea:not(:disabled)', '.textarea-box', '文字'],
  ['number-input--all-states', 'app-number-input input:not(:disabled)', '.number-input-box', '12'],
  ['autocomplete--all-sizes', 'app-autocomplete input', '.autocomplete-box', null],
  ['search-field--default', 'app-search-field input', '.search-field', '文字'],
  ['select--interactive', '.select-box', '.select-box', null],
];
/** 框線讀本體 --border/control-strong 的其他地方：[範例, 量框線的那一層, 要先點什麼]。FILL_CASES 的欄位也一起對。
 *  只看對比不夠：名稱寫錯時會用備用的淺灰，深色底上對比反而更高 */
export const STRONG = '--border/control-strong';
export const STRONG_CASES = [
  ['input--in-field', '.input-wrap--readonly .input-box'],
  ['date-picker--default', '.dp-trigger', '.dp-trigger'],
  ['upload-dropzone--default', '.upload-dropzone'],
  ['button--shortcut-appearances', 'app-button[data-case="outlined-neutral"] button.btn'],
];
/** 選了會變色的元件：[範例, 選擇器, 至少幾個]。用真的滑鼠量平常、滑過、點一下之後、點過再滑過，字都要 4.5:1 */
export const CLICK_CASES = [
  ['check-chip--all-themes', 'app-check-chip button.chip', 3],
  ['radio-chip--all-sizes', 'app-radio-chip .chip', 3],
];
/** icon-btn 的 [範例, data-case]（停用的不量） */
export const ICON_CASES = [['icon-btn--primary-filled', 'primary-filled'], ...['normal', 'normal-selected', 'warning', 'card-btn', 'card-btn-pd-small', 'card-btn-pd-small-selected', 'modal', 'section-btn', 'drag', 'block', 'block-transparent'].map((c) => ['icon-btn--state-colors', c])];
/** button 的外觀，跟 check-button-colors.mjs 同一份名單。單行和雙行（標題加說明）都量平常、滑過、按下；停用的不量 */
export const BUTTON_CASES = Object.keys(EXPECTED);
/** 平常有框線的 button：框線配按鈕底色要 3:1 */
export const BUTTON_BORDERED = BUTTON_CASES.filter((n) => n.startsWith('outlined-'));
/** 還沒過的，附理由。鍵是「範例 選擇器 文字」 */
export const KNOWN = {};
const PAGE_BG = '#0f1318';
const PAGE_BG_RGB = 'rgb(15, 19, 24)';
/** 量線的幾種：線不見了就要紅 */
const LINES = ['border', 'underline', 'outline', 'inline-outline', 'edge'];

// 進場動畫先直接跳到結尾再量：剛出現的那一刻 opacity 是 0，會量成 1.00（轉圈這種一直重複的跳過）
const readAll = (page, sel, what = 'color') => page.evaluate(([sel, what]) => (document.getAnimations().forEach((a) => a.effect?.getComputedTiming().endTime !== Infinity && a.finish()), [...document.querySelectorAll(sel)]).filter((e) => e.getClientRects().length).map((e) => {
  const layers = [];
  const own = getComputedStyle(e);
  const color = { color: own.color, placeholder: getComputedStyle(e, '::placeholder').color, before: getComputedStyle(e, '::before').color, border: own.borderTopColor, underline: own.borderBottomColor, fill: own.backgroundColor, outline: own.outlineColor, 'inline-outline': own.outlineColor, edge: own.borderTopColor }[what];
  // 框線、底色跟元件外面的底比；文字跟元件自己的底比，edge 是框線跟元件自己的底比
  for (let n = ['border', 'underline', 'fill', 'outline'].includes(what) ? e.parentElement : e; n; n = n.parentElement) layers.push(getComputedStyle(n).backgroundColor);
  // 字自己的 opacity 會讓它變淡，brightness 會連底一起變暗：都算進去。其他 filter 算不準，直接報錯
  const fade = what === 'color' ? parseFloat(own.opacity) : 1;
  let filtered = false;
  let bright = 1;
  for (let n = e; n; n = n.parentElement) {
    const f = getComputedStyle(n).filter;
    const b = f.match(/^brightness\(([\d.]+)\)$/);
    if (b) bright *= +b[1];
    else if (/brightness|contrast|opacity/.test(f)) filtered = true;
  }
  return { fade, filtered, bright, text: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 30), color, line: (([style, width]) => style !== 'none' && parseFloat(width) > 0)({ underline: [own.borderBottomStyle, own.borderBottomWidth], outline: [own.outlineStyle, own.outlineWidth], 'inline-outline': [own.outlineStyle, own.outlineWidth] }[what] ?? [own.borderTopStyle, own.borderTopWidth]), layers, canvas: getComputedStyle(document.documentElement).backgroundColor };
}), [sel, what]);

/** 照順序點：一個選擇器，或好幾個（例如先點儲存格，把手出現了再點把手） */
const clickAll = async (page, click) => {
  for (const sel of [click ?? []].flat()) await page.locator(sel).first().click();
};

const openNavPanel = async (page) => {
  await page.locator('.side-nav__item--current').first().hover();
  await page.waitForSelector('.nav-link-panel__link');
  await page.waitForTimeout(400); // 等進場動畫播完，移進去才不會落空
};

/** 樣式檔裡，每一段 @include mx.dark { … } 設定了哪些變數。數大括號找結尾，寫成一行、縮排不同都找得到 */
export function darkVarsIn(scss) {
  // 字串、兩種註解照出現的順序一起認：分開拿的話，// 裡的 /* 會吃掉後面的程式，字串裡的 // 會被當成註解
  const code = scss.replace(/"[^"\n]*"|'[^'\n]*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  return [...code.matchAll(/@include\s+mx\.dark\s*(?:\(\s*\)\s*)?\{/g)].flatMap((m) => {
    let end = m.index + m[0].length;
    for (let depth = 1; depth && end < code.length; end++) depth += { '{': 1, '}': -1 }[code[end]] ?? 0;
    return [...code.slice(m.index, end).matchAll(/(?<![\w-])(--(?:[\w-]|\\.)+)\s*:/g)].map((v) => v[1]);
  });
}

/** 每一段 @include mx.dark-in-body { … } 裡，[選擇器, 變數] 各是什麼 */
export function darkInBodyIn(scss) {
  const code = scss.replace(/"[^"\n]*"|'[^'\n]*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  return [...code.matchAll(/@include\s+mx\.dark-in-body\s*(?:\(\s*\)\s*)?\{/g)].flatMap((m) => {
    const start = m.index + m[0].length;
    let end = start;
    for (let depth = 1; depth && end < code.length; end++) depth += { '{': 1, '}': -1 }[code[end]] ?? 0;
    return [...code.slice(start, end - 1).matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap(([, sel, body]) => darkVarsIn(`@include mx.dark {${body}}`).map((v) => [sel.trim(), v]));
  });
}

/** 關閉時會讀不到的顏色變數。元件裡面的一層（不是元件本身）單獨留下來播關閉動畫時，會離開元件放回 body，
 *  寫在 :host、mx.dark 的變數都對不到它，底色會變透明。樣式裡有「.某一層.ds-overlay-leaving」就是這種 */
export function varsLostOnLeave(scss) {
  const code = scss.replace(/"[^"\n]*"|'[^'\n]*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  // 留下來的是元件本身（:host(.ds-overlay-leaving)）時，:host 的變數還在，不算
  if (!code.replace(/:host\([^)]*\)/g, ':host').includes('.ds-overlay-leaving')) return [];
  const onHost = [...code.matchAll(/:host(?![\w-])[^{};]*\{/g)].flatMap((m) => {
    let end = m.index + m[0].length;
    for (let depth = 1; depth && end < code.length; end++) depth += { '{': 1, '}': -1 }[code[end]] ?? 0;
    return [...code.slice(m.index + m[0].length, end).matchAll(/(?<![\w-])(--(?:[\w-]|\\.)+)\s*:/g)].map((v) => v[1]);
  });
  return [...new Set([...onHost, ...darkVarsIn(scss)])];
}

export async function checkDarkTheme(dir) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&globals=theme:dark&id=`;
  const browser = await chromium.launch();
  const rows = [];
  const failures = [];
  const notes = [];
  const add = (label, r, min) => {
    const dim = ([x, y, z, a]) => [...[x, y, z].map((v) => Math.min(255, v * (r.bright ?? 1))), a];
    const bg = dim(effectiveBg(r.layers, r.canvas));
    const fg = dim(parse(r.color));
    const c = contrast(over([...fg.slice(0, 3), (fg[3] ?? 1) * (r.fade ?? 1)], bg), bg);
    if (r.filtered) failures.push(`${label}：有 filter，量到的不是畫面上的顏色`);
    rows.push({ label, fg: hex(fg), bg: hex(bg), c, min });
    if (KNOWN[label]) {
      if (c >= min) failures.push(`${label}：已經到 ${c.toFixed(2)}，從 KNOWN 拿掉`);
      else notes.push(`${label}：${c.toFixed(2)}（${KNOWN[label]}）`);
    } else if (c < min) failures.push(`${label}：${hex(fg)} 配 ${hex(bg)} 只有 ${c.toFixed(2)}，要 ${min}`);
  };
  const open = async (id, ready) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
    await page.goto(base + id);
    await page.waitForSelector(ready, { timeout: 15000 });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
    const body = hex(parse(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)));
    if (body !== PAGE_BG) failures.push(`${id}：頁面底色是 ${body}，沒有切到深色（應該是 ${PAGE_BG}）`);
    return page;
  };
  /** 框線要等於 STRONG 當下的值。深色、跟著電腦、列印都量，量完切回深色 */
  const strongBorder = async (page, box, label) => {
    const look = async (theme, media) => {
      await page.emulateMedia({ media: 'screen', colorScheme: 'light', ...media });
      return page.evaluate(([box, name, theme]) => {
        const root = document.documentElement;
        if (theme) root.setAttribute('data-theme', theme);
        else root.removeAttribute('data-theme');
        const probe = document.body.appendChild(document.createElement('i'));
        probe.style.color = getComputedStyle(root).getPropertyValue(name).trim();
        const want = probe.style.color && getComputedStyle(probe).color;
        probe.remove();
        return { got: getComputedStyle(document.querySelector(box)).borderTopColor, want };
      }, [box, STRONG, theme]);
    };
    const light = await look('');
    const dark = await look('dark');
    if (!light.want || !dark.want || light.want === dark.want) failures.push(`${STRONG}：本體沒有給深淺兩個值（${light.want || '空的'}、${dark.want || '空的'}）`);
    for (const [what, r, want] of [
      ['淺色', light, light.want], ['深色', dark, dark.want],
      ['跟著電腦，電腦是深色', await look('auto', { colorScheme: 'dark' }), dark.want], ['跟著電腦，電腦是淺色', await look('auto'), light.want],
      ['列印（跟著電腦）', await look('auto', { colorScheme: 'dark', media: 'print' }), light.want], ['列印（一律深色）', await look('dark', { media: 'print' }), light.want],
    ]) if (r.got !== want) failures.push(`${label} ${what}：框線是 ${r.got}，應該是 ${STRONG} 的 ${want}`);
    await look('dark');
  };
  try {
    await Promise.all([...new Set(CASES.map(([id]) => id))].map(async (id) => {
      const own = CASES.filter(([i]) => i === id);
      const page = await open(id, own[0][1]);
      for (const [, sel, min, atLeast, what] of own) {
        const found = await readAll(page, sel, what);
        if (found.length < atLeast) failures.push(`${id} ${sel}：只量到 ${found.length} 個，至少要 ${atLeast} 個`);
        if (LINES.includes(what) && found.some((r) => !r.line)) failures.push(`${id} ${sel}：沒有框線`);
        for (const r of found) add(`${id} ${sel} ${what ? `[${what}] ` : ''}${r.text}`.trim(), r, min);
      }
      await page.close();
    }));
    const read = (page, sel) => page.evaluate((sel) => {
      const btn = document.querySelector(sel);
      const layers = [];
      for (let n = btn; n; n = n.parentElement) layers.push(getComputedStyle(n).backgroundColor);
      return { color: getComputedStyle(btn.querySelector('app-icon svg')).color, layers, canvas: getComputedStyle(document.documentElement).backgroundColor };
    }, sel);
    let page;
    let current = '';
    for (const [id, name] of ICON_CASES) {
      const sel = `app-icon-btn[data-case="${name}"] button.icon-btn`;
      if (id !== current) {
        await page?.close();
        page = await open(id, `${sel} app-icon svg`);
        current = id;
      }
      const btn = page.locator(sel);
      add(`icon-btn ${name} 平常`, await read(page, sel), 3);
      if (!(await hoverOn(btn))) failures.push(`icon-btn ${name}：:hover 沒有套上`);
      add(`icon-btn ${name} 滑過`, await read(page, sel), 3);
      if (!(await pressOn(page, btn))) failures.push(`icon-btn ${name}：:active 沒有套上`);
      add(`icon-btn ${name} 按下`, await read(page, sel), 3);
      await page.mouse.up();
      await page.mouse.move(0, 0);
    }
    for (const [id, field, box, value] of FILL_CASES) {
      const page = await open(id, field);
      const el = page.locator(field).first();
      const cls = () => page.evaluate((b) => { const e = document.querySelector(b); return `${e.className} ${e.parentElement.className}`; }, box);
      const measure = async (state) => {
        const [b] = await readAll(page, box, 'border');
        if (!b?.line) failures.push(`${id} ${box} ${state}：沒有框線`);
        add(`${id} ${box} ${state} [border]`, b, 3);
        await strongBorder(page, box, `${id} ${box} ${state}`);
      };
      if (value === null) {
        await el.click();
        await measure('打開');
        await page.locator('.panel-option, .autocomplete-option').first().click();
      } else {
        await el.fill(value);
        await measure('填寫中');
      }
      await page.evaluate(() => document.activeElement?.blur());
      await page.mouse.move(0, 0);
      await page.waitForFunction((b) => /--(actived|filled)/.test(`${document.querySelector(b).className} ${document.querySelector(b).parentElement.className}`), box, { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(400);
      if (!/--(actived|filled)/.test(await cls())) failures.push(`${id} ${box}：填了值，但沒有變成有值的狀態`);
      await measure('有值');
      if (value !== null) add(`${id} ${field} 有值 文字`, (await readAll(page, field))[0], 4.5);
      await page.close();
    }
    for (const [id, sel, atLeast] of CLICK_CASES) {
      const page = await open(id, sel);
      const n = await page.locator(sel).count();
      if (n < atLeast) failures.push(`${id} ${sel}：只量到 ${n} 個，至少要 ${atLeast} 個`);
      for (let i = 0; i < n; i++) {
        const el = page.locator(sel).nth(i);
        const measure = async (state) => add(`${id} ${sel} ${(await el.textContent()).trim()} ${state}`, (await readAll(page, sel))[i], 4.5);
        await page.mouse.move(0, 0);
        await measure('平常');
        if (!(await hoverOn(el))) failures.push(`${id} 第 ${i + 1} 個：:hover 沒有套上`);
        await measure('滑過');
        const before = await el.getAttribute('class');
        await el.click();
        await page.mouse.move(0, 0);
        if ((await el.getAttribute('class')) === before) failures.push(`${id} 第 ${i + 1} 個：點了沒有變`);
        await measure('點過');
        if (!(await hoverOn(el))) failures.push(`${id} 第 ${i + 1} 個：點過後 :hover 沒有套上`);
        await measure('點過再滑過');
      }
      await page.close();
    }
    for (const [id, name, target, state, click, parts] of STATE_CASES) {
      const page = await open(id, [click ?? target].flat()[0]);
      const label = `${name} ${{ rest: '平常', hover: '滑過', press: '按下', focus: '鍵盤焦點', kb: '滑鼠停著改用鍵盤' }[state]}`;
      if (click) {
        await clickAll(page, click);
        await page.waitForSelector(target);
        await page.mouse.move(0, 0);
      }
      const el = page.locator(target).first();
      // 結果清單要先看到滑鼠在別的地方，才把移進來算成滑過
      await page.mouse.move(1, 1);
      if (state === 'hover' && !(await hoverOn(el))) failures.push(`${label}：:hover 沒有套上`);
      if (state === 'press' && !(await pressOn(page, el))) failures.push(`${label}：:active 沒有套上`);
      // 外層能捲動時 Tab 會先停在外層，所以按到停在這種元素為止
      if (state === 'focus') for (let i = 0; i < 12 && !(i && (await page.evaluate((t) => !!document.activeElement?.matches(t), target))); i++) await page.keyboard.press('Tab');
      if (state === 'kb') {
        await hoverOn(el);
        for (let i = 0; i < 4 && !(await el.evaluate((e) => e.matches('[data-kb-mode]:not([data-kb-focus])'))); i++) await page.keyboard.press('ArrowDown');
      }
      for (const [sel, min, what] of parts) {
        await page.waitForSelector(sel, { state: 'attached', timeout: 3000 }).catch(() => {});
        const found = await readAll(page, sel, what);
        if (!found.length) failures.push(`${label} ${sel}：沒有量到`);
        if (LINES.includes(what) && found.some((r) => !r.line)) failures.push(`${label} ${sel}：沒有${what.includes('outline') ? '焦點框' : '框線'}`);
        for (const r of found) add(`${label} ${sel} ${what ? `[${what}] ` : ''}${r.text}`.trim(), r, min);
      }
      if (state === 'press') await page.mouse.up();
      await page.close();
    }
    // 導覽面板：滑鼠移開就收起來，所以從側邊導覽的項目直接移進面板
    for (const state of ['平常', '滑過', '按下']) {
      const id = 'side-nav--with-children';
      const page = await open(id, '.side-nav__item');
      await openNavPanel(page);
      const link = page.locator('.nav-link-panel__link:not(.nav-link-panel__link--current)').first();
      if (state === '滑過' && !(await hoverOn(link))) failures.push(`導覽面板 ${state}：:hover 沒有套上`);
      if (state === '按下' && !(await pressOn(page, link))) failures.push(`導覽面板 ${state}：:active 沒有套上`);
      for (const sel of ['.nav-link-panel__heading', '.nav-link-panel__label']) {
        const found = await readAll(page, sel);
        if (!found.length) failures.push(`導覽面板 ${state} ${sel}：沒有量到`);
        for (const r of found) add(`導覽面板 ${state} ${sel} ${r.text}`, r, 4.5);
      }
      await page.close();
    }
    {
      const id = 'side-nav--with-children';
      const page = await open(id, '.side-nav__item');
      await openNavPanel(page);
      await page.keyboard.press('Shift'); // 讓瀏覽器當成鍵盤操作，才會出現焦點框
      const sel = '.nav-link-panel__link--current';
      await page.locator(sel).first().focus();
      const found = await readAll(page, `${sel}:focus-visible`, 'inline-outline');
      if (!found.length) failures.push('導覽面板 目前頁 鍵盤焦點：沒有量到');
      for (const r of found) {
        if (!r.line) failures.push('導覽面板 目前頁 鍵盤焦點：沒有焦點框');
        add(`導覽面板 目前頁 鍵盤焦點 [inline-outline] ${r.text}`, r, 3);
      }
      await page.close();
    }
    for (const [id, box, click] of STRONG_CASES) {
      const page = await open(id, box);
      if (click) await page.locator(click).first().click();
      await page.mouse.move(0, 0);
      await strongBorder(page, box, `${id} ${box}`);
      await page.close();
    }
    for (const [id, sel, token, click, thenHover] of OPAQUE_CASES) {
      const page = await open(id, click ?? sel);
      if (click) await page.locator(click).first().click();
      if (thenHover) await page.locator(thenHover).first().hover();
      await page.waitForSelector(sel, { state: 'attached' });
      const [got, want] = await page.evaluate(([sel, token]) => {
        const probe = document.body.appendChild(document.createElement('i'));
        probe.style.backgroundColor = `var(${CSS.escape(token)})`;
        return [document.querySelector(sel), probe].map((e) => getComputedStyle(e).backgroundColor);
      }, [sel, token]);
      if (got !== want || (parse(got)[3] ?? 1) < 1) failures.push(`${id} ${sel}：深色底色是 ${got}，應該是 ${token} 的 ${want}，而且不透明`);
      await page.close();
    }
    for (const [id, atLeast] of SHIMMER_CASES) {
      const page = await open(id, '.sk-shimmer');
      const bars = await page.evaluate(() => [...document.querySelectorAll('.sk-shimmer')].map((e) => {
        const layers = [];
        for (let n = e.parentElement; n; n = n.parentElement) layers.push(getComputedStyle(n).backgroundColor);
        return { stops: getComputedStyle(e).backgroundImage.match(/rgba?\([^)]*\)/g) ?? [], layers, canvas: getComputedStyle(document.documentElement).backgroundColor };
      }));
      if (bars.length < atLeast) failures.push(`${id} 閃光條：只量到 ${bars.length} 條，至少要 ${atLeast} 條`);
      if (bars.some((b) => !b.stops.length)) failures.push(`${id} 閃光條：沒有漸層色`);
      const seen = new Set();
      for (const b of bars) for (const s of b.stops) {
        const bg = effectiveBg(b.layers, b.canvas);
        const c = contrast(over(parse(s), bg), bg);
        const label = `${id} 閃光條 ${hex(parse(s))} 配 ${hex(bg)}`;
        if (seen.has(label)) continue;
        seen.add(label);
        rows.push({ label, fg: hex(parse(s)), bg: hex(bg), c, min: SOFT[0] });
        if (c < SOFT[0] || c > SOFT[1]) failures.push(`${label}：${c.toFixed(2)}，要在 ${SOFT.join(' 到 ')} 之間`);
      }
      await page.close();
    }
    // 文件預覽：讓 PDF 一直讀不完，停在載入骨架。骨架對卡片、閃光條對骨架都要看得出來；圖片後面是白的，去背的圖才看得清楚
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
      await page.addInitScript(() => {
        const real = window.fetch;
        window.fetch = (url, ...rest) => (String(url).startsWith('data:application/pdf') ? new Promise(() => {}) : real(url, ...rest));
      });
      await page.goto(`${base}doc-preview--pdf-error`);
      await page.waitForSelector('.doc-preview-skeleton-page', { timeout: 15000 });
      const [card, bone, stops] = await page.evaluate(() => {
        const e = document.querySelector('.doc-preview-skeleton-page');
        return [getComputedStyle(e.closest('.doc-preview-card')).backgroundColor, getComputedStyle(e).backgroundColor, getComputedStyle(e, '::before').backgroundImage.match(/rgba?\([^)]*\)/g) ?? []];
      });
      const shine = stops.find((c) => (parse(c)[3] ?? 1) > 0);
      if (!shine) failures.push('文件預覽的載入骨架：沒有閃光條的顏色');
      for (const [what, top, under] of [['骨架對卡片', bone, card], ...(shine ? [['閃光條對骨架', shine, bone]] : [])]) {
        const bg = parse(under);
        const c = contrast(over(parse(top), bg), bg);
        rows.push({ label: `文件預覽 載入中 ${what}`, fg: hex(parse(top)), bg: hex(bg), c, min: SOFT[0] });
        if (c < SOFT[0] || c > SOFT[1]) failures.push(`文件預覽 載入中 ${what}：${c.toFixed(2)}，要在 ${SOFT.join(' 到 ')} 之間`);
      }
      await page.close();
      const image = await open('doc-preview--default', '.doc-preview-img');
      const paper = await image.evaluate(() => getComputedStyle(document.querySelector('.doc-preview-img')).backgroundColor);
      if (paper !== 'rgb(255, 255, 255)') failures.push(`文件預覽的圖片：後面是 ${paper}，要是白的`);
      await image.close();
    }
    for (const group of BACKDROP_CASES) {
      let last = parse(PAGE_BG_RGB);
      for (const [id, sel] of group) {
        const page = await open(id, sel);
        const color = await page.evaluate((s) => getComputedStyle(document.querySelector(s)).backgroundColor, sel);
        const now = over(parse(color), parse(PAGE_BG_RGB));
        const sum = (c) => c[0] + c[1] + c[2];
        if (sum(now) >= sum(last)) failures.push(`${id} ${sel}：遮罩蓋在頁面上是 ${hex(now)}，要比 ${hex(last)} 暗`);
        last = now;
        await page.close();
      }
    }
    for (const [id, sel, names, click, thenHover] of DARK_VARS) {
      const page = await open(id, [click ?? sel].flat()[0]);
      await clickAll(page, click);
      if (thenHover) await page.locator(thenHover).first().hover();
      await page.waitForSelector(sel, { state: 'attached' });
      const look = (theme, media) => page.emulateMedia({ media: 'screen', colorScheme: 'light', ...media }).then(() => page.evaluate(([sel, names, theme]) => {
        if (theme) document.documentElement.setAttribute('data-theme', theme);
        else document.documentElement.removeAttribute('data-theme');
        const c = getComputedStyle(document.querySelector(sel));
        return names.map((n) => c.getPropertyValue(n).trim());
      }, [sel, names, theme]));
      const light = await look('');
      const dark = await look('dark');
      names.forEach((n, i) => { if (!light[i] && n !== '--chip-cancel-hover') failures.push(`${id} ${n}：淺色沒有值`); if (!dark[i] || dark[i] === light[i]) failures.push(`${id} ${n}：深色沒有換值（${dark[i] || '空的'}）`); });
      for (const [what, theme, media, want] of [
        ['跟著電腦，電腦是深色', 'auto', { colorScheme: 'dark' }, dark], ['跟著電腦，電腦是淺色', 'auto', {}, light],
        ['列印（跟著電腦）', 'auto', { colorScheme: 'dark', media: 'print' }, light], ['列印（一律深色）', 'dark', { media: 'print' }, light],
      ]) (await look(theme, media)).forEach((v, i) => { if (v !== want[i]) failures.push(`${id} ${names[i]} ${what}：${v || '空的'}，應該是 ${want[i] || '空的'}`); });
      await page.close();
    }
    // 日期面板：打開、選一格，再打開量（選中的格子要有才算量到）
    {
      const id = 'date-picker--default';
      const page = await open(id, '.dp-trigger');
      await page.locator('.dp-trigger').click();
      await page.locator('.cell-btn:not(:disabled)').first().click();
      await page.waitForSelector('.dp-panel', { state: 'detached' });
      await page.locator('.dp-trigger').click();
      await page.waitForSelector('.cell-btn--selected');
      for (const [sel, atLeast] of [['.cell-btn:not(:disabled)', 12], ['.cell-btn--selected', 1], ['.dp-panel__header-label', 1]]) {
        const found = await readAll(page, sel);
        if (found.length < atLeast) failures.push(`${id} ${sel}：只量到 ${found.length} 個，至少要 ${atLeast} 個`);
        for (const r of found) add(`${id} ${sel} ${r.text}`, r, 4.5);
      }
      const cell = page.locator('.cell-btn:not(:disabled):not(.cell-btn--selected)').first();
      if (!(await hoverOn(cell))) failures.push(`${id}：格子的 :hover 沒有套上`);
      for (const r of await readAll(page, '.cell-btn:hover')) add(`${id} 格子滑過 ${r.text}`, r, 4.5);
      await page.close();
    }
    // 標籤編號放在選單項目上：平常、滑過、按下、選中都量。反白的圓形跟那一列的底色也要分得出來（3:1）
    {
      const id = 'label--number-on-rows';
      const page = await open(id, '.label__number-badge');
      for (const name of ['一般', '選中', '危險', '灰底標籤']) {
        const row = `app-menu-item[data-row="${name}"]`;
        const dot = `${row} .label__number-badge`;
        const mi = page.locator(`${row} .mi`);
        const measure = async (state) => {
          const [r] = await readAll(page, dot);
          if (!r) { failures.push(`${id} ${name}：沒有量到編號`); return; }
          add(`${id} ${name} ${state} 數字`, r, 4.5);
          if (state === '平常') return; // 沒有底色的列在選單那一批處理
          add(`${id} ${name} ${state} 標題`, (await readAll(page, `${row} .mi__label`))[0], 4.5);
          if (name !== '灰底標籤') add(`${id} ${name} ${state} 圓形`, (await readAll(page, dot, 'fill'))[0], 3);
        };
        await page.mouse.move(0, 0);
        await measure(name === '選中' || name === '灰底標籤' ? '選中' : '平常');
        if (!(await hoverOn(mi))) failures.push(`${id} ${name}：:hover 沒有套上`);
        await measure('滑過');
        if (!(await pressOn(page, mi))) failures.push(`${id} ${name}：:active 沒有套上`);
        await measure('按下');
        await page.mouse.up();
      }
      await page.close();
    }
    const readButton = (page, sel) => page.evaluate((sel) => {
      const btn = document.querySelector(sel);
      const layers = [];
      for (let n = btn; n; n = n.parentElement) layers.push(getComputedStyle(n).backgroundColor);
      const color = (cls) => { const el = btn.querySelector(cls); return el ? getComputedStyle(el).color : null; };
      return { text: color('.btn__text'), key: color('.btn__key'), desc: color('.btn__desc'), border: getComputedStyle(btn).borderTopColor, line: getComputedStyle(btn).borderTopStyle !== 'none' && parseFloat(getComputedStyle(btn).borderTopWidth) > 0, layers, canvas: getComputedStyle(document.documentElement).backgroundColor };
    }, sel);
    for (const [id, prefix, parts] of [['button--shortcut-appearances', '', ['text', 'key']], ['button--shortcut-with-description', 'desc-', ['text', 'desc']]]) {
      const page = await open(id, `app-button[data-case="${prefix}${BUTTON_CASES[0]}"] button.btn`);
      for (const name of BUTTON_CASES) {
        const sel = `app-button[data-case="${prefix}${name}"] button.btn`;
        const btn = page.locator(sel);
        const measure = async (state) => {
          const r = await readButton(page, sel);
          for (const part of parts) {
            const label = `button ${prefix}${name} ${{ text: '文字', key: '快速鍵', desc: '說明' }[part]} ${state}`;
            if (r[part]) add(label, { ...r, color: r[part] }, 4.5);
            else failures.push(`${label}：沒有量到`);
          }
          if (!prefix && state === '平常' && BUTTON_BORDERED.includes(name) && !r.line) failures.push(`button ${name}：沒有框線`);
          if (!prefix && state === '平常' && BUTTON_BORDERED.includes(name)) add(`button ${name} 框線 ${state}`, { ...r, color: r.border }, 3);
        };
        await measure('平常');
        if (!(await hoverOn(btn))) failures.push(`button ${prefix}${name}：:hover 沒有套上`);
        await measure('滑過');
        if (!(await pressOn(page, btn))) failures.push(`button ${prefix}${name}：:active 沒有套上`);
        await measure('按下');
        await page.mouse.up();
        await page.mouse.move(0, 0);
      }
      await page.close();
    }
    // ── 開關與外層 ── 每種外觀讀按鈕平常的底色、字色、框線，比對整組
    {
      const page = await open('button--shortcut-appearances', 'app-button[data-case] button.btn');
      const looks = () => page.evaluate((names) => names.map((n) => {
        const c = getComputedStyle(document.querySelector(`app-button[data-case="${n}"] button.btn`));
        return `${n}：底 ${c.backgroundColor}、字 ${c.color}、框 ${c.borderTopColor}`;
      }), BUTTON_CASES);
      const theme = (v) => page.evaluate((v) => (v ? document.documentElement.setAttribute('data-theme', v) : document.documentElement.removeAttribute('data-theme')), v);
      const same = (label, got, want) => got.forEach((g, i) => { if (g !== want[i]) failures.push(`${label}：${g}，應該是 ${want[i]}`); });
      await theme('dark');
      const dark = await looks();
      await theme('');
      const light = await looks();
      if (dark.some((d, i) => d === light[i] && !['filled-primary', 'filled-success', 'filled-danger'].includes(BUTTON_CASES[i]))) failures.push('開關：有外觀切成深色後跟淺色一樣');
      await theme('auto');
      await page.emulateMedia({ colorScheme: 'dark' });
      same('跟著電腦，電腦是深色', await looks(), dark);
      await page.emulateMedia({ colorScheme: 'light' });
      same('跟著電腦，電腦是淺色', await looks(), light);
      await page.emulateMedia({ colorScheme: 'dark', media: 'print' });
      same('列印（跟著電腦）', await looks(), light);
      await theme('dark');
      same('列印（一律深色）', await looks(), light);
      await page.emulateMedia({ colorScheme: null, media: null });
      // 選單項目、結果清單的列滑過時會把這三個字色換成白色；按鈕有自己的底色，不能跟著變
      await page.evaluate(() => ['body', 'title', 'body-light'].forEach((n) => document.documentElement.style.setProperty(`--text/${n}`, '#ffffff')));
      same('外層把 --text/body 換成白色（深色）', await looks(), dark);
      await theme('');
      same('外層把 --text/body 換成白色（淺色）', await looks(), light);
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  // 用到共用深色樣式的元件都要在 DARK_VARS，新的元件忘了加就會紅。搬到 body 的（dark-in-body）另外對，
  // 而且要用搬出去的那個元素量：元件本身常有同名的變數，只對名稱的話漏掉也不會發現
  const shared = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src/app/shared');
  for (const [dir, suffix] of [['components', ''], ['directives', '-directive']]) {
    const src = path.join(shared, dir);
    for (const file of readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.scss'))) {
      const name = file.split(path.sep)[0] + suffix;
      const scss = readFileSync(path.join(src, file), 'utf8');
      const listed = DARK_VARS.filter(([id, sel]) => id.startsWith(`${name}--`) || sel === `app-${name}`).flatMap(([, , v]) => v);
      for (const v of varsLostOnLeave(scss)) failures.push(`${file} 的 ${v} 寫在元件本身，關閉時會讀不到、變透明：改寫在留下來播動畫的那一層，深色用 mx.dark-in-body`);
      for (const v of darkVarsIn(scss)) if (!listed.includes(v)) failures.push(`${file} 的 ${v} 有深色值，要加進 DARK_VARS`);
      for (const [sel, v] of darkInBodyIn(scss)) if (!DARK_VARS.some(([, s, names]) => s === sel && names.includes(v))) failures.push(`${name} 搬到 body 的 ${sel} 的 ${v} 有深色值，要加進 DARK_VARS，選擇器寫 ${sel}`);
    }
  }
  for (const [id, sel, , atLeast] of [...CASES, ...CLICK_CASES.map(([a, b, n]) => [a, b, 0, n])]) if (!(atLeast >= 1)) failures.push(`${id} ${sel}：「至少要量到幾個」要 1 以上`);
  for (const k of Object.keys(KNOWN)) if (!rows.some((r) => r.label === k)) failures.push(`KNOWN 的「${k}」沒有量到`);
  return { rows, failures, notes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'storybook-static');
  const { rows, failures, notes } = await checkDarkTheme(dir);
  for (const r of rows) console.log(`${r.label}\t${r.fg}\t${r.bg}\t${r.c.toFixed(2)}\t${r.min}`);
  for (const n of notes) console.log(`已知還沒過：${n}`);
  if (failures.length) {
    console.error(`深色檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else console.log(`深色檢查通過：${rows.length} 組`);
}
