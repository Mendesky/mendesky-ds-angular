import { splitShortcut } from '../button/button-shortcut';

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
/** KeyboardEvent 的 Meta：Mac 是 ⌘，Windows 是 Win 鍵，不是 Ctrl */
const META: KeyFace = { face: ['⌘', 'Win'], name: ['Command', 'Windows'] };
const TAB: KeyFace = { face: ['⇥', 'Tab'], name: ['Tab', 'Tab'] };
const BACKSPACE: KeyFace = { face: ['⌫', 'Backspace'], name: ['Delete', 'Backspace'] };
const DELETE: KeyFace = { face: ['⌦', 'Delete'], name: ['Forward Delete', 'Delete'] };

/** 標點鍵：畫面照原樣，報讀念名稱。報讀軟體預設會略過一部分標點，只給符號會聽不到 */
const PUNCTUATION: readonly (readonly [string, string])[] = [
  ['?', '問號'], ['/', '斜線'], ['\\', '反斜線'], ['|', '直線'], ['+', '加號'], ['-', '減號'], ['=', '等號'], ['_', '底線'],
  ['.', '句點'], [',', '逗號'], [';', '分號'], [':', '冒號'], ["'", '單引號'], ['"', '雙引號'], ['`', '反引號'], ['~', '波浪號'],
  ['[', '左方括號'], [']', '右方括號'], ['{', '左大括號'], ['}', '右大括號'], ['(', '左括號'], [')', '右括號'],
  ['<', '小於'], ['>', '大於'], ['!', '驚嘆號'], ['@', '小老鼠'], ['#', '井字號'], ['$', '錢字號'], ['%', '百分號'],
  ['^', '插入號'], ['&', '和號'], ['*', '星號'],
];

/** 寫法（小寫）→ 鍵。用 Map，不用物件：鍵名叫 constructor 之類的字也不會撞到內建屬性 */
const KEYS = new Map<string, KeyFace>([
  ['mod', COMMAND], ['⌘', COMMAND], ['cmd', COMMAND], ['command', COMMAND], ['meta', META],
  ['ctrl', CONTROL], ['control', CONTROL], ['⌃', CONTROL],
  ['alt', OPTION], ['option', OPTION], ['⌥', OPTION],
  ['shift', SHIFT], ['⇧', SHIFT],
  ['enter', ENTER], ['return', ENTER], ['↵', ENTER], ['⏎', ENTER],
  ['esc', ESC], ['escape', ESC], ['⎋', ESC],
  ['arrowup', UP], ['up', UP], ['↑', UP],
  ['arrowdown', DOWN], ['down', DOWN], ['↓', DOWN],
  ['arrowleft', LEFT], ['left', LEFT], ['←', LEFT],
  ['arrowright', RIGHT], ['right', RIGHT], ['→', RIGHT],
  ['space', SPACE], [' ', SPACE],
  ['⇥', TAB], ['⌫', BACKSPACE], ['⌦', DELETE],
  ...PUNCTUATION.map(([face, name]): [string, KeyFace] => [face, same(face, name)]),
]);

/**
 * 把 keys 字串拆成一個一個鍵。拆法跟按鈕的快速鍵提示相同，再補兩種按鈕不用管的寫法：
 * 結尾的「+」是「+」鍵本身（Mod++、⌘+），連寫的方向鍵一個一框（↑↓）。
 */
export function splitKeys(text: string): string[] {
  const s = text.trim();
  if (s.length > 1 && s.endsWith('+')) return [...splitKeys(s.slice(0, -1).replace(/\+$/, '')), '+'];
  return splitShortcut(s).flatMap((k) => (/^[↑↓←→]{2,}$/.test(k) ? [...k] : k));
}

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

/** 按鍵給報讀軟體念的名稱，不含符號（⌘ → Command、↑ → 向上鍵、? → 問號） */
export function keyName(key: string, platform: KeyPlatform = 'auto'): string {
  return KEYS.get(key.toLowerCase())?.name[column(platform)] ?? keyFace(key, platform);
}
