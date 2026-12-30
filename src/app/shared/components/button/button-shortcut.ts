/** Mac 修飾鍵符號：快速鍵提示裡沒有「+」時，這幾個符號各自一框 */
const MAC_MODIFIERS = '⌘⇧⌥⌃';

/**
 * app-button 的快速鍵提示拆成一鍵一框（框只給眼睛看，報讀念原字串）：
 * 1. 有「+」：用「+」拆，例 `Ctrl+Shift+P` → Ctrl、Shift、P。拆出空的一段（例 `Ctrl++`）就整段一框。
 * 2. 沒有「+」：⌘ ⇧ ⌥ ⌃ 各自一框，其餘連在一起的字合成一框，例 `⌘⇧P` → ⌘、⇧、P。
 * 3. 其他字串整段一框，例 `F5`。空字串或只有空白 → 沒有框。
 *
 * 不從 src/index.ts 匯出：這是內部的拆法，不是對外 API。
 * app-keycap 的 keys 字串也用它拆（keycap/key-name.ts 的 splitKeys），改拆法時兩邊都要看。
 */
export function splitShortcut(shortcut: string): string[] {
  const s = shortcut.trim();
  if (!s) return [];
  if (s.includes('+')) {
    const parts = s.split('+').map((p) => p.trim());
    return parts.every((p) => p) ? parts : [s];
  }
  const keys: string[] = [];
  let rest = '';
  for (const ch of s) {
    if (MAC_MODIFIERS.includes(ch)) {
      if (rest.trim()) keys.push(rest.trim());
      rest = '';
      keys.push(ch);
    } else {
      rest += ch;
    }
  }
  if (rest.trim()) keys.push(rest.trim());
  return keys;
}
