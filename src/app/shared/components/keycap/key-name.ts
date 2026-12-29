/** 按鍵要照哪一種鍵盤顯示；auto＝看使用者的作業系統 */
export type KeyPlatform = 'auto' | 'mac' | 'other';

interface KeyFace {
  /** 畫面上的字：[Mac, 其他] */
  face: [string, string];
  /** 報讀軟體念的名稱：[Mac, 其他] */
  name: [string, string];
}

const same = (face: string, name = face): KeyFace => ({ face: [face, face], name: [name, name] });

const COMMAND: KeyFace = { face: ['⌘', 'Ctrl'], name: ['Command', 'Control'] };
const CONTROL: KeyFace = { face: ['⌃', 'Ctrl'], name: ['Control', 'Control'] };
const OPTION: KeyFace = { face: ['⌥', 'Alt'], name: ['Option', 'Alt'] };
const SHIFT: KeyFace = { face: ['⇧', 'Shift'], name: ['Shift', 'Shift'] };
const ENTER = same('↵', 'Enter');
const ESC = same('Esc', 'Escape');
const UP = same('↑', '向上鍵');
const DOWN = same('↓', '向下鍵');
const LEFT = same('←', '向左鍵');
const RIGHT = same('→', '向右鍵');
const SPACE = same('空白鍵');

/** 寫法（小寫）→ 鍵。用 Map，不用物件：鍵名叫 constructor 之類的字也不會撞到內建屬性 */
const KEYS = new Map<string, KeyFace>([
  ['mod', COMMAND], ['⌘', COMMAND], ['cmd', COMMAND], ['command', COMMAND], ['meta', COMMAND],
  ['ctrl', CONTROL], ['control', CONTROL], ['⌃', CONTROL],
  ['alt', OPTION], ['option', OPTION], ['⌥', OPTION],
  ['shift', SHIFT], ['⇧', SHIFT],
  ['enter', ENTER], ['return', ENTER], ['↵', ENTER],
  ['esc', ESC], ['escape', ESC],
  ['arrowup', UP], ['up', UP], ['↑', UP],
  ['arrowdown', DOWN], ['down', DOWN], ['↓', DOWN],
  ['arrowleft', LEFT], ['left', LEFT], ['←', LEFT],
  ['arrowright', RIGHT], ['right', RIGHT], ['→', RIGHT],
  ['space', SPACE], [' ', SPACE],
]);

/** 使用者是不是用 Apple 的裝置（鍵盤上是 ⌘、⌥）。沒有 navigator（伺服器端算圖）時當成不是 */
export function isApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const data = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  return /mac|iphone|ipad|ipod/i.test(data?.platform || navigator.platform || '');
}

function column(platform: KeyPlatform): 0 | 1 {
  return (platform === 'auto' ? isApplePlatform() : platform === 'mac') ? 0 : 1;
}

/**
 * 按鍵在畫面上的字：Mod、⌘ 在 Mac 是 ⌘、其他是 Ctrl；Alt、⌥ 在 Mac 是 ⌥、其他是 Alt。
 * 不認得的鍵（N、F2、Home）原樣回傳，單一英文字母轉大寫。
 */
export function keyFace(key: string, platform: KeyPlatform = 'auto'): string {
  const known = KEYS.get(key.toLowerCase());
  if (known) return known.face[column(platform)];
  return /^[a-z]$/.test(key) ? key.toUpperCase() : key;
}

/** 按鍵給報讀軟體念的名稱，不含符號（⌘ → Command、↑ → 向上鍵） */
export function keyName(key: string, platform: KeyPlatform = 'auto'): string {
  return KEYS.get(key.toLowerCase())?.name[column(platform)] ?? keyFace(key, platform);
}
