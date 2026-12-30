/**
 * 量 :hover、:active、:focus-visible（選單裡是 [data-kb-focus]），以及強制色彩模式（Windows 高對比）下最後勝出的樣式。
 *
 * Karma 的瀏覽器做不出滑過、按住，也開不了強制色彩，所以：
 * 把含 `match` 的樣式表複製一份，偽類換成同權重的 class（st-hover、st-active、st-focus），
 * 關掉漸變，插在原本那份後面，再停用原本那份。權重與先後順序都沒變，
 * 元素加上那幾個 class 後量到的 computed style，就是真的滑過、按住時勝出的那條規則給的值。
 * `forcedColors` 為 true 時，另把 @media (forced-colors: active) 裡的規則改成無條件生效；
 * `touch` 為 true 時，同樣處理觸控裝置的 @media (hover: none) and (pointer: coarse)。
 *
 * 只看規則在不在看不出這件事：權重比較高、或排在後面的規則會蓋過它。
 * 回傳還原函式；測試結束前一定要呼叫，不然後面的測試量到的是複製的那份。
 */
export function emulateStateCascade(match: string, opts: { forcedColors?: boolean; touch?: boolean } = {}): () => void {
  const isOn = (r: CSSRule): r is CSSMediaRule =>
    r instanceof CSSMediaRule
    && ((!!opts.forcedColors && r.conditionText.includes('forced-colors: active'))
      || (!!opts.touch && r.conditionText.includes('hover: none')));
  const sheets = Array.from(document.styleSheets).filter((sheet) => {
    if (sheet.disabled) return false;
    try {
      return Array.from(sheet.cssRules).some((r) => r.cssText.includes(match));
    } catch {
      return false;
    }
  });
  if (sheets.length === 0) throw new Error(`找不到含「${match}」的樣式表`);
  const clones = sheets.map((sheet) => {
    const css = Array.from(sheet.cssRules)
      .map((r) => (isOn(r) ? Array.from(r.cssRules).map((x) => x.cssText).join('\n') : r.cssText))
      .join('\n')
      // 「(forced-colors: active)」冒號後面有空格，不會被換掉
      .replace(/:hover\b/g, '.st-hover')
      .replace(/:active\b/g, '.st-active')
      .replace(/:focus-visible\b/g, '.st-focus')
      // 選單裡的鍵盤焦點看 [data-kb-focus]（選單只在最後一次操作是鍵盤時掛上，見 menu-context 的 KEYBOARD_FOCUS_ATTR）：
      // 加 st-focus 也算，真的掛上屬性也照樣算；:is() 的權重取裡面最高的，屬性跟 class 一樣，權重不變
      .replace(/\[data-kb-focus\]/g, ':is([data-kb-focus], .st-focus)')
      // 底色、字色有漸變：不關掉的話，換狀態當下量到的是漸變起點（上一個狀態）的顏色
      + '\n* { transition: none !important; }';
    const el = document.createElement('style');
    el.textContent = css;
    const owner = sheet.ownerNode as Element;
    owner.parentNode!.insertBefore(el, owner.nextSibling);
    sheet.disabled = true;
    return { el, sheet };
  });
  return () => {
    clones.forEach(({ el, sheet }) => {
      el.remove();
      sheet.disabled = false;
    });
  };
}

/** 系統色（Highlight、HighlightText 這類）在這個瀏覽器算出來的顏色 */
export function systemColor(name: string): string {
  const probe = document.createElement('div');
  probe.style.color = name;
  document.body.appendChild(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  return value;
}

/** 提案 C 的顏色（2026-12-14 定案），測試與檢查腳本共用同一組值 */
export const OPTION_COLORS = {
  /** 滑過、鍵盤選到：--option/hover，calmblue/75 #287ea9 */
  hover: 'rgb(40, 126, 169)',
  /** 按下：--option/pressed，calmblue/80 #1a6489 */
  pressed: 'rgb(26, 100, 137)',
  /** 選中：--option/selected，calmblue/100 #073045 */
  selected: 'rgb(7, 48, 69)',
  /** 選中再滑過、再按下的內框：--option/selected-hover-ring，焦點框色 #3a9ccd */
  ring: 'rgb(58, 156, 205)',
  /** 危險項滑過：--option/danger-hover，red/90 #a53b3b */
  dangerHover: 'rgb(165, 59, 59)',
  /** 危險項按下：--option/danger-pressed，red/100 #812e2e */
  dangerPressed: 'rgb(129, 46, 46)',
  /** 藍底、紅底上的字：--option/text-on-fill，#ffffff */
  textOnFill: 'rgb(255, 255, 255)',
  /** 平常的字與說明字：--text/body #686868 */
  body: 'rgb(104, 104, 104)',
  /** 危險項平常的字：#c94848 */
  danger: 'rgb(201, 72, 72)',
  transparent: 'rgba(0, 0, 0, 0)',
} as const;
