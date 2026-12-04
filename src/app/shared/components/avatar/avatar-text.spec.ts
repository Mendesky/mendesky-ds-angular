import { avatarDisplayText, stripBrackets } from './avatar-text';

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe('avatarDisplayText — first（取第一個字，預設）', () => {
  const cases: Array<[string, string]> = [
    ['林', '林'],
    ['王小明', '王'],
    ['Alex Chen', 'A'],
    ['Alex', 'A'],
    ['', ''],
    ['+3', '+3'],
  ];
  for (const [text, shown] of cases) {
    it(`「${text}」顯示「${shown}」`, () => expect(avatarDisplayText(text, 'first')).toBe(shown));
  }

  it('罕用字開頭（𠮷田）：顯示完整的「𠮷」，不會切成半個字', () => {
    const shown = avatarDisplayText('𠮷田', 'first');
    expect(shown).toBe('𠮷');
    expect(LONE_SURROGATE.test(shown)).toBeFalse();
  });
});

describe('avatarDisplayText — lastTwo（取最後兩個字）', () => {
  const cases: Array<[string, string, string]> = [
    ['一個字的名字', '林', '林'],
    ['兩個字的名字', '林一', '林一'],
    ['三個字中文名', '王小明', '小明'],
    ['三個字中文名', '陳安安', '安安'],
    ['英文名取第一個詞和最後一個詞的字首', 'Alex Chen', 'AC'],
    ['英文名的字首轉大寫', 'alex chen', 'AC'],
    ['英文名有三個詞，取第一個和最後一個', 'Alex Bo Chen', 'AC'],
    ['單字英文名只取一個字首', 'Alex', 'A'],
    ['空字串', '', ''],
    ['溢出計數整段顯示', '+3', '+3'],
    ['半形括號和括號裡的字先去掉（不去會取到「I)」）', '單位 陳安安(部門AI)', '安安'],
    ['全形括號和括號裡的字先去掉', '陳安安（部門）', '安安'],
    ['括號在中間也去掉', '陳(部門)安安', '安安'],
    ['包好幾層的括號整組去掉', '陳安安(部門(AI))', '安安'],
    ['沒有收尾的括號：從括號開始到最後都去掉', '陳安安(部門', '安安'],
    ['只有括號：什麼都不顯示', '(部門)', ''],
    ['空白去掉後再取', '陳 安 安', '安安'],
    ['前後的空白不算', '  陳安安  ', '安安'],
    ['英文名後面的括號去掉', 'Alex Chen (AI)', 'AC'],
  ];
  for (const [why, text, shown] of cases) {
    it(`${why}：「${text}」顯示「${shown}」`, () => expect(avatarDisplayText(text, 'lastTwo')).toBe(shown));
  }

  it('罕用字結尾（山田𠮷）：顯示「田𠮷」兩個完整的字，不會切成半個字', () => {
    const shown = avatarDisplayText('山田𠮷', 'lastTwo');
    expect(shown).toBe('田𠮷');
    expect(Array.from(shown).length).toBe(2);
    expect(LONE_SURROGATE.test(shown)).toBeFalse();
  });
});

describe('stripBrackets', () => {
  it('落單的收尾括號也去掉', () => expect(stripBrackets('陳安安)')).toBe('陳安安'));
});
