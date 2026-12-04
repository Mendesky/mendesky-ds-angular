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
    ['只有括號：改用括號裡的字', '(外部)', '外部'],
    ['只有全形括號：改用括號裡的字', '（部門）', '部門'],
    ['只有括號、裡面是英文：改用括號裡的字，照英文規則', '(AI)', 'A'],
    ['好幾組括號都去掉後沒剩字：改用括號裡的字', '(外部)(AI)', 'A'],
    ['沒有收尾的括號在最前面：去掉後沒剩字，改用括號裡的字', '(台北 陳安安', '安安'],
    ['方頭括號【】去掉', '陳安安【台北】', '安安'],
    ['半形方括號 [] 去掉', '陳安安[AI]', '安安'],
    ['全形方括號［］去掉', '陳安安［AI］', '安安'],
    ['六角括號〔〕去掉', '陳安安〔台北〕', '安安'],
    ['不同括號包好幾層，整組去掉', '陳安安【台北(AI)】', '安安'],
    ['只有方頭括號：改用括號裡的字', '【外部】', '外部'],
    ['中英混合（單位簡稱＋英文名）：只看英文單字', '嘉威 Annie Chen', 'AC'],
    ['中英混合＋括號：先去括號，再只看英文單字', '嘉威 Annie Chen(台北市所)', 'AC'],
    ['中英混合，只有一個英文單字：只取它的字首', '嘉威 Annie', 'A'],
    ['英文名在前、中文名在後：中文字不取', 'Annie 陳', 'A'],
    ['中文名在前、英文名在後：中文字不取', '陳 Annie', 'A'],
    ['中文名和英文名之間沒有空白：取英文字母，不取中文字', '陳Annie', 'A'],
    ['單位簡稱＋中文名＋英文名：只看英文單字', '嘉威 陳安安 Annie', 'A'],
    ['帶符號的英文字母也算英文，符號照留', 'Émile Zola', 'ÉZ'],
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
  it('落單的收尾方頭括號也去掉', () => expect(stripBrackets('陳安安】')).toBe('陳安安'));
});

describe('avatarDisplayText — first 不受新規則影響', () => {
  it('只有括號：照舊取第一個字「(」', () => expect(avatarDisplayText('(外部)', 'first')).toBe('('));
  it('中英混合：照舊取第一個字', () => expect(avatarDisplayText('嘉威 Annie Chen', 'first')).toBe('嘉'));
});
