/**
 * 頭像上顯示哪幾個字。
 *
 * - first：取第一個字（預設，既有用法）。
 * - lastTwo（使用者 12-03 決定、12-04 補定英文名與括號）：
 *   1. 去掉括號和括號裡的字，半形、全形的 ()（）【】[]［］〔〕都算。去掉後沒剩任何字（例如「(外部)」），
 *      改用括號裡的字（只拿掉括號符號）再照下面取。
 *   2. 剩下的名字裡有英文單字時，只看英文單字：取第一個和最後一個英文單字的字首、大寫（Alex Chen → AC、
 *      嘉威 Annie Chen → AC、Annie 陳 → A），中文字不取；只有一個英文單字就只取一個字首。
 *   3. 沒有英文單字時，去掉空白、取最後兩個字（陳安安 → 安安）。
 *
 * 兩種模式：用「+」開頭的字（溢出計數，例如「+3」）整段照顯示。
 * 以 Unicode 字元（code point）切字，不以 UTF-16 單位切：罕用字（例如「𠮷」）才不會被切成半個字。
 */
export type AvatarTextMode = 'first' | 'lastTwo';

const OPEN = '(（【[［〔';
const CLOSE = ')）】]］〕';
const esc = (chars: string) => chars.replace(/[\]\[]/g, '\\$&');
/** 一組沒有再包括號的括號 */
const INNERMOST_BRACKETS = new RegExp(`[${esc(OPEN)}][^${esc(OPEN + CLOSE)}]*[${esc(CLOSE)}]`, 'gu');
const UNCLOSED_TO_END = new RegExp(`[${esc(OPEN)}].*$`, 'u');
const ANY_BRACKET = new RegExp(`[${esc(OPEN + CLOSE)}]`, 'gu');
/** 英文字母（拉丁字母，含 é 這類帶符號的字母） */
const LATIN = /\p{Script=Latin}/u;

/** 去掉括號和括號裡的字。有包好幾層時從裡面一層一層去；沒有收尾的括號，從它開始到最後都去掉；落單的收尾括號也去掉。 */
export function stripBrackets(text: string): string {
  let s = text;
  let prev: string;
  do {
    prev = s;
    s = s.replace(INNERMOST_BRACKETS, '');
  } while (s !== prev);
  return s.replace(UNCLOSED_TO_END, '').replace(ANY_BRACKET, '');
}

function lastTwo(name: string): string {
  const words = name.split(/\s+/).filter((w) => LATIN.test(w));
  if (words.length > 0) {
    // 每個英文單字的字首：第一個英文字母（「陳Annie」取 A，不取「陳」）
    const initial = (w: string) => (Array.from(w).find((c) => LATIN.test(c)) ?? '').toUpperCase();
    return words.length === 1 ? initial(words[0]) : initial(words[0]) + initial(words[words.length - 1]);
  }
  return Array.from(name.replace(/\s+/g, '')).slice(-2).join('');
}

export function avatarDisplayText(text: string, mode: AvatarTextMode): string {
  if (!text) return '';
  if (text.startsWith('+')) return text;
  if (mode !== 'lastTwo') return Array.from(text)[0] ?? '';

  const stripped = stripBrackets(text);
  // 去掉括號後沒剩任何字：改用括號裡的字
  const name = stripped.trim() ? stripped : text.replace(ANY_BRACKET, '');
  return lastTwo(name);
}
