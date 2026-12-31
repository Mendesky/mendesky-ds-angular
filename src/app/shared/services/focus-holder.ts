/**
 * 疊在視窗外殼上、自己管焦點的浮層（目前是 app-doc-preview）。在 host 上加這個屬性，
 * 它拿著焦點時，底下的 app-modal-shell 進場、退場都不會把焦點搶走。
 */
export const FOCUS_HOLDER_ATTR = 'data-ds-focus-holder';

/** 外殼本來要把焦點還給誰，但焦點還在浮層裡、先沒還。浮層關閉時接著還 */
const deferred = new WeakMap<Element, HTMLElement[]>();

/** 焦點現在在哪個自己管焦點的浮層裡；不在就是 null */
export function activeFocusHolder(): Element | null {
  return document.activeElement?.closest(`[${FOCUS_HOLDER_ATTR}]`) ?? null;
}

/** 外殼退場時焦點在浮層裡：把要還的對象交給浮層 */
export function deferFocusReturn(holder: Element, target: HTMLElement): void {
  deferred.set(holder, [...(deferred.get(holder) ?? []), target]);
}

/** 浮層關閉時焦點還給誰：打開它的元件；已經不在頁面上時，依序看底下已關閉的外殼交代的對象 */
export function focusReturnTarget(holder: Element, opener: Element | null): HTMLElement | null {
  const candidates = [opener, ...(deferred.get(holder) ?? [])];
  return candidates.find((el): el is HTMLElement => el instanceof HTMLElement && el !== document.body && el.isConnected) ?? null;
}
