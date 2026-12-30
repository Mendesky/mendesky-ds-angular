// 標籤編號（app-label 的 showNumberedList）：Karma 進不去的狀態、量不到的字，在範例網站量。
//   1. 數字有沒有對齊圓心：量畫出來的字。Chromium、WebKit、Firefox，1、2、3 倍螢幕。
//      再把置中的樣式拿掉量一次，偏移要明顯變大，證明量得到。
//   2. 有底色的列給標籤的兩個顏色：--label-dot-bg 要等於那一列的字色，--label-dot-text 要等於那一列的底色。
//      結果清單、動作選單的 ghost 按鈕，淺色、深色，用真的滑鼠滑過、按下。
//   3. 有自己底色的標籤，淺色時圓形跟標籤底色 3:1、數字 4.5:1（深色在 check-dark-theme.mjs）。
//   4. 強制色彩：選中的選單項目、面板開著的選單項目、選中的頁籤，兩個顏色也要跟那一列一樣（系統色）。
//
// 用法：node scripts/check-label-number.mjs [storybook-static 目錄]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, firefox } from '@playwright/test';
import { serve, hoverOn, pressOn, parse, contrast } from './check-button-colors.mjs';

/** 數字的墨跡中心離圓心最多幾 px（上下、左右）。量到最大的是 Linux 的 Firefox 1 倍螢幕，0.51 */
export const LIMIT = 0.6;
/** 拿掉置中的樣式後，每個瀏覽器至少有一種螢幕要比修好時多偏幾 px。不要求每一種：WebKit 在 1 倍螢幕把位置取整數，看不出差別 */
export const MIN_SHIFT = 0.5;
export const BROKEN = '.label__number { line-height: normal !important; margin-top: 0 !important; transform: none !important; }';
/** [範例, 列的選擇器, 名稱]；滑過、按下都量 */
export const ROWS = [
  ['result-list--groups', '.rl__option', '結果清單的列'],
  ['menu-item--state-colors', 'app-button[data-case="ghost-primary"] button.btn', '選單的 ghost 按鈕'],
  ['menu-item--state-colors', 'app-button[data-case="ghost-neutral"] button.btn', '選單的灰色 ghost 按鈕'],
  ['menu-item--state-colors', 'app-button[data-case="ghost-danger"] button.btn', '選單的危險 ghost 按鈕'],
];
/** 淺色時圓形跟標籤底色不到 3:1 的標籤：已知限制，見 label.component.scss。修好了要從這裡拿掉，不然檢查會紅 */
export const FAINT = ['SoftBlue', 'Blue', 'SeaGreen', 'Golden', 'Salmon', 'Grey70', 'KanbanDealClosed'];
/** [範例, 列的選擇器, 名稱] */
export const FORCED = [
  ['label--number-on-rows', 'app-menu-item[data-row="選中"] .mi', '選中的選單項目'],
  ['menu-item--opens-panel', '.mi--panel-open', '面板開著的選單項目'],
  ['tabs--pill-equal', '.tabs__tab--selected', '選中的頁籤'],
];

/** 放一個用這兩個變數上色的東西進那一列，讀瀏覽器算出來的顏色 */
const pair = (loc) => loc.evaluate((row) => {
  const probe = document.createElement('span');
  probe.style.cssText = 'transition:none;background:var(--label-dot-bg, transparent);color:var(--label-dot-text, transparent)';
  row.append(probe);
  const p = getComputedStyle(probe), r = getComputedStyle(row);
  const out = { dotBg: p.backgroundColor, dotText: p.color, rowText: r.color, rowBg: r.backgroundColor };
  probe.remove();
  return out;
});

const inkOffset = async (page, dpr) => {
  const png = (await page.locator('.label__number-badge').first().screenshot()).toString('base64');
  return page.evaluate(async ([png, dpr]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const [W, H] = [img.width, img.height];
    const ctx = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, W, H).data;
    const rows = Array(H).fill(0), cols = Array(W).fill(0);
    // 深灰圓（#686868＝104）上的白字；圓的邊緣不看，會混到外面的白底
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if ((x + 0.5 - W / 2) ** 2 + (y + 0.5 - H / 2) ** 2 > (W / 2 - 1.2 * dpr) ** 2) continue;
      const v = Math.min(1, Math.max(0, (d[(y * W + x) * 4] - 104) / 151));
      rows[y] = Math.max(rows[y], v);
      cols[x] = Math.max(cols[x], v);
    }
    const middle = (a) => {
      const first = a.findIndex((v) => v > 0.15);
      if (first < 0) return NaN;
      const last = a.length - 1 - [...a].reverse().findIndex((v) => v > 0.15);
      return (first + 1 - a[first] + last + a[last]) / 2;
    };
    return { down: (middle(rows) - H / 2) / dpr, right: (middle(cols) - W / 2) / dpr };
  }, [png, dpr]);
};

export async function checkLabelNumber(dir) {
  const server = await serve(dir);
  const url = (id, theme = 'light') => `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&globals=theme:${theme}&id=${id}`;
  const failures = [], rows = [];
  try {
    for (const [name, type] of Object.entries({ chromium, webkit, firefox })) {
      const browser = await type.launch();
      let shift = 0;
      for (const dpr of [1, 2, 3]) {
        const page = await browser.newPage({ viewport: { width: 900, height: 600 }, deviceScaleFactor: dpr });
        await page.goto(url('label--icons-and-numbers'));
        await page.waitForSelector('.label__number-badge');
        const loaded = await page.evaluate(async () => (await document.fonts.load('600 10px "Noto Sans TC"', '01')).length > 0);
        if (!loaded) { failures.push(`${name}：Noto Sans TC 沒有載入，量的數字沒有意義`); await page.close(); continue; }
        const fixed = await inkOffset(page, dpr);
        await page.addStyleTag({ content: BROKEN });
        const broken = await inkOffset(page, dpr);
        rows.push(`${name} ${dpr}x 往下 ${fixed.down.toFixed(2)} 往右 ${fixed.right.toFixed(2)}，拿掉置中後往下 ${broken.down.toFixed(2)}`);
        if (!(Math.abs(fixed.down) <= LIMIT && Math.abs(fixed.right) <= LIMIT)) failures.push(`${name} ${dpr}x：數字離圓心 ${fixed.down.toFixed(2)}、${fixed.right.toFixed(2)}px，上限 ${LIMIT}`);
        shift = Math.max(shift, broken.down - fixed.down || 0);
        await page.close();
      }
      if (shift < MIN_SHIFT) failures.push(`${name}：拿掉置中後最多只多偏 ${shift.toFixed(2)}px，量不出差別`);
      await browser.close();
    }
    const browser = await chromium.launch();
    const compare = (label, r) => {
      rows.push(`${label} 圓形 ${r.dotBg} 數字 ${r.dotText}`);
      if (r.dotBg !== r.rowText) failures.push(`${label}：圓形 ${r.dotBg}，那一列的字是 ${r.rowText}`);
      if (r.dotText !== r.rowBg) failures.push(`${label}：數字 ${r.dotText}，那一列的底是 ${r.rowBg}`);
    };
    for (const theme of ['light', 'dark']) for (const [id, sel, name] of ROWS) {
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      await page.goto(url(id, theme));
      const row = page.locator(sel).first();
      await row.waitFor();
      if ((await page.evaluate(() => document.documentElement.dataset.theme ?? 'light')) !== theme) failures.push(`${name}：沒有切到 ${theme}`);
      // 換底色有漸變，等它停下來再讀
      await page.addStyleTag({ content: '* { transition: none !important; }' });
      // 結果清單要先看過滑鼠在別的地方，才把移過來算成真的移動
      await page.mouse.move(1, 1);
      if (!(await hoverOn(row))) failures.push(`${name}：:hover 沒有套上`);
      // 結果清單的滑過是元件收到滑鼠事件後才標上去的
      await row.evaluate(async (el) => { for (let i = 0; i < 60 && getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)'; i++) await new Promise(requestAnimationFrame); });
      compare(`${theme} ${name} 滑過`, await pair(row));
      if (!(await pressOn(page, row))) failures.push(`${name}：:active 沒有套上`);
      compare(`${theme} ${name} 按下`, await pair(row));
      await page.close();
    }
    {
      const page = await browser.newPage();
      await page.goto(url('label--number-on-solid'));
      await page.waitForSelector('.label__number-badge');
      const labels = await page.evaluate(() => [...document.querySelectorAll('app-label')].map((el) => {
        const dot = getComputedStyle(el.querySelector('.label__number-badge'));
        return { color: el.dataset.color, bg: getComputedStyle(el.querySelector('.label')).backgroundColor, dot: dot.backgroundColor, text: dot.color };
      }));
      if (labels.length < 22) failures.push(`有底色的標籤：只量到 ${labels.length} 個，至少要 22 個`);
      for (const l of labels) {
        const [digit, circle] = [contrast(parse(l.dot), parse(l.text)), contrast(parse(l.bg), parse(l.dot))];
        rows.push(`light ${l.color} 數字 ${digit.toFixed(2)} 圓形 ${circle.toFixed(2)}`);
        if (digit < 4.5) failures.push(`light ${l.color}：數字 ${digit.toFixed(2)}，至少要 4.5`);
        if (FAINT.includes(l.color) ? circle >= 3 : circle < 3) failures.push(`light ${l.color}：圓形 ${circle.toFixed(2)}，${FAINT.includes(l.color) ? '已經合格，從 FAINT 拿掉' : '至少要 3'}`);
      }
      await page.close();
    }
    for (const [id, sel, name] of FORCED) {
      const page = await browser.newPage({ forcedColors: 'active' });
      await page.goto(url(id));
      const row = page.locator(sel).first();
      await row.waitFor();
      if (!(await page.evaluate(() => matchMedia('(forced-colors: active)').matches))) failures.push(`${name}：強制色彩沒有打開`);
      compare(`強制色彩 ${name}`, await pair(row));
      await page.close();
    }
    await browser.close();
  } finally {
    server.close();
  }
  return { rows, failures };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'storybook-static');
  const { rows, failures } = await checkLabelNumber(dir);
  for (const r of rows) console.log(r);
  if (failures.length) {
    console.error(`標籤編號檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else console.log(`標籤編號檢查通過：${rows.length} 組`);
}
