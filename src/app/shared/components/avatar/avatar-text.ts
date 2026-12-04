/**
 * 頭像上顯示哪幾個字。
 *
 * - first：取第一個字（預設，既有用法）。
 * - lastTwo：取名字的最後兩個字。先去掉括號和括號裡的字（半形、全形都算），
 *   名字裡有中日韓文字就再去掉空白、取最後兩個字；沒有（英文名）就取第一個詞和最後一個詞的字首、大寫（Alex Chen → AC），
 *   只有一個詞就只取一個字首（Alex → A）。
 *
 * 兩種模式：用「+」開頭的字（溢出計數，例如「+3」）整段照顯示。
 * 以 Unicode 字元（code point）切字，不以 UTF-16 單位切：罕用字（例如「𠮷」）才不會被切成半個字。
 */
export type AvatarTextMode = 'first' | 'lastTwo';

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
/** 一組沒有再包括號的括號（半形或全形） */
const INNERMOST_BRACKETS = /[(（][^()（）]*[)）]/g;

/** 去掉括號和括號裡的字。有包好幾層時從裡面一層一層去；沒有收尾的括號，從它開始到最後都去掉；落單的收尾括號也去掉。 */
export function stripBrackets(text: string): string {
  let s = text;
  let prev: string;
  do {
    prev = s;
    s = s.replace(INNERMOST_BRACKETS, '');
  } while (s !== prev);
  return s.replace(/[(（].*$/u, '').replace(/[)）]/g, '');
}

export function avatarDisplayText(text: string, mode: AvatarTextMode): string {
  if (!text) return '';
  if (text.startsWith('+')) return text;
  if (mode !== 'lastTwo') return Array.from(text)[0] ?? '';

  const name = stripBrackets(text);
  if (CJK.test(name)) {
    return Array.from(name.replace(/\s+/g, '')).slice(-2).join('');
  }
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const initial = (w: string) => (Array.from(w)[0] ?? '').toUpperCase();
  return words.length === 1 ? initial(words[0]) : initial(words[0]) + initial(words[words.length - 1]);
}
