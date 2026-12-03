// toast 動作按鈕的字有沒有跟訊息的字垂直對齊：在範例網站（有載入 Noto Sans TC）量字的墨跡位置。
//
// 為什麼不放 Karma：Karma 沒載入 Noto Sans TC，每台機器的中文字型不同（見 src/app/shared/testing/text-layout.helpers.ts），
// 0.5px 等級的對齊量不準。範例網站的 preview-head 有載入這個字型。
//
// 量法：整個 toast 截一張圖，只在訊息、按鈕各自的範圍內找跟底色差很多的像素（字的墨跡），取最上、最下列的中點，
// 算「按鈕字中線 − 訊息字中線」（正數＝按鈕比較低）。進場動畫 0.3 秒，等 800ms 才量。
// 量桌機 1280 寬、手機 390 寬，1、2、3 倍螢幕密度，success、error、loading 三種，兩組純中文的訊息與按鈕文字，共 72 個組合。
// 每個組合量兩次：先量修好的樣子；再加一段樣式把這個尺寸改壞（見 BREAK），量第二次。
// 修好的要在門檻內，改壞的要超過門檻，兩件都成立才通過。兩次的差都印出來，換主機、換瀏覽器版本時看得到落在哪裡。
//
// 門檻：照修好、改壞兩組實測的中間值定，兩邊各留 0.25px 以上（數字見 PR 說明，macOS 與 CI 的 ubuntu-24.04 都量）。
//   一個裝置像素是 1/螢幕密度 px，中線取最上、最下列的中點，所以 1 倍時量到的差只會是 0、0.5、1、1.5…px。
//   桌機、手機寬度的結果相同：寬度只改 toast 多寬，不改上下位置。
//
// 用法：node scripts/check-toast-align.mjs [storybook-static 目錄]
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

function serve(dir) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let file = path.join(dir, decodeURIComponent(url.pathname));
    if (!file.startsWith(dir)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

export const LIMITS = { S: 0.75, M: 0.7 };
const STORIES = { S: 'process-toast--with-undo-small', M: 'process-toast--with-undo' };
const TEXTS = [['儲存失敗，請重試', '重試'], ['已刪除三筆資料', '復原']];
// 桌機 1280 寬（右下角、固定寬）、手機 390 寬（上方置中、寬度跟著螢幕）
const VIEWPORTS = [{ width: 1280, height: 720 }, { width: 390, height: 844 }];

/**
 * 整個 toast 截一張圖，在同一張圖裡找訊息、按鈕各自範圍內的墨跡最上、最下列，回傳兩者中線的差（CSS px）。
 * 截圖範圍的起點取整數 CSS px：螢幕密度是整數倍，起點就落在裝置像素上。
 * 不分開截兩張：小數起點會被對齊到裝置像素，兩張各自偏移不同，相減會多出約 0.2px 的誤差。
 */
async function inkDiff(page, boxes, dsf) {
  const t = boxes.toast;
  const x0 = Math.floor(t.x);
  const y0 = Math.floor(t.y);
  const clip = { x: x0, y: y0, width: Math.ceil(t.x + t.w) - x0, height: Math.ceil(t.y + t.h) - y0 };
  const buf = await page.screenshot({ clip });
  // 每個範圍換成這張圖裡的裝置像素（只取完整落在範圍內的像素）
  const area = (b) => ({
    x1: Math.ceil((b.x - x0) * dsf), x2: Math.floor((b.x + b.w - x0) * dsf),
    y1: Math.ceil((b.y - y0) * dsf), y2: Math.floor((b.y + b.h - y0) * dsf),
  });
  const mids = await page.evaluate(async ([b64, areas]) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    const g = cv.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    return areas.map(({ x1, x2, y1, y2 }) => {
      const i0 = (y1 * cv.width + x1) * 4;
      const bg = [d[i0], d[i0 + 1], d[i0 + 2]];
      let top = -1;
      let bot = -1;
      for (let y = y1; y < y2; y++) {
        for (let x = x1; x < x2; x++) {
          const i = (y * cv.width + x) * 4;
          if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 120) {
            if (top < 0) top = y;
            bot = y;
            break;
          }
        }
      }
      return top < 0 ? null : (top + bot + 1) / 2;
    });
  }, [buf.toString('base64'), [area(boxes.msg), area(boxes.act)]]);
  const [m, a] = mids;
  return m === null || a === null ? null : (a - m) / dsf;
}

/**
 * 注入版：同一頁量完修好的樣子後，加一段樣式把這個尺寸改壞再量一次（不改原始碼）。
 * 壞掉的每一組都要超過門檻，CI 才算通過：每次都證明「壞掉一定抓得到」。
 *   S：行高蓋回 normal（等於拿掉這次的修正）
 *   M：也加 line-height 1.4（「兩種尺寸統一一下」）
 */
export const BREAK = {
  S: '.toast--size-S .toast__action { line-height: normal !important; }',
  M: '.toast--size-M .toast__action { line-height: 1.4 !important; }',
};

async function measure(page, dsf) {
  const boxes = await page.evaluate(() => {
    const R = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    return { toast: R(document.querySelector('.toast')), msg: R(document.querySelector('.toast__msg')), act: R(document.querySelector('.toast__action')) };
  });
  const raw = await inkDiff(page, boxes, dsf);
  return raw === null ? null : +raw.toFixed(2);
}

/** 量每個組合；回傳 { rows, failures }。rows 每筆有修好的差 diff 與注入後的差 broken */
export async function checkToastAlign(dir, { limits = LIMITS } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const browser = await chromium.launch();
  const rows = [];
  const failures = [];
  try {
    for (const size of ['S', 'M'])
      for (const type of ['success', 'error', 'loading'])
        for (const vp of VIEWPORTS)
        for (const dsf of [1, 2, 3])
          for (const [msg, act] of TEXTS) {
            const page = await browser.newPage({ viewport: vp, deviceScaleFactor: dsf });
            await page.goto(`${base}${STORIES[size]}&args=type:${type};duration:600000`);
            await page.waitForSelector('.toast__action', { timeout: 15000 });
            // 範例的選單沒列的值，Storybook 會退回預設值，畫出來是別的類型；先確認真的是要量的類型與尺寸
            if (!(await page.locator(`.toast--${type}.toast--size-${size}`).count())) {
              failures.push(`${size}・${type}：範例畫出來不是 ${size}・${type}，網址參數沒生效`);
              await page.close();
              continue;
            }
            const fontOk = await page.evaluate(async () => {
              await document.fonts.load('500 16px "Noto Sans TC"', '儲存');
              await document.fonts.load('600 14px "Noto Sans TC"', '重試');
              return document.fonts.check('500 16px "Noto Sans TC"', '儲存') && document.fonts.check('600 14px "Noto Sans TC"', '重試');
            });
            if (!fontOk) {
              failures.push('範例網站沒有載入 Noto Sans TC，量不準，不比對');
              await page.close();
              return { rows, failures };
            }
            await page.evaluate(([m, a]) => {
              document.querySelector('.toast__msg').textContent = m;
              document.querySelector('.toast__action').textContent = a;
            }, [msg, act]);
            await page.waitForTimeout(800);
            const diff = await measure(page, dsf);
            await page.addStyleTag({ content: BREAK[size] });
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
            const broken = await measure(page, dsf);
            await page.close();
            const label = `${size}・${type}・${vp.width}寬・${dsf}x・「${msg}／${act}」`;
            if (diff === null || broken === null) {
              failures.push(`${label}：找不到字的墨跡`);
              continue;
            }
            rows.push({ size, type, width: vp.width, dsf, msg, diff, broken });
            if (Math.abs(diff) > limits[size]) failures.push(`${label}：按鈕字比訊息字${diff > 0 ? '低' : '高'} ${Math.abs(diff)}px，超過 ${limits[size]}px`);
            if (Math.abs(broken) <= limits[size]) failures.push(`${label}：故意改壞（${BREAK[size]}）後只差 ${Math.abs(broken)}px，沒超過 ${limits[size]}px，門檻抓不到壞掉的樣子`);
          }
  } finally {
    await browser.close();
    server.close();
  }
  return { rows, failures };
}

/** 修好、改壞兩組各自的絕對值範圍 */
export function ranges(rows, size) {
  const r = rows.filter((x) => x.size === size);
  const abs = (k) => r.map((x) => Math.abs(x[k]));
  return { fixedMin: Math.min(...abs('diff')), fixedMax: Math.max(...abs('diff')), brokenMin: Math.min(...abs('broken')), brokenMax: Math.max(...abs('broken')) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = process.argv[2] ?? path.join(repo, 'storybook-static');
  const { rows, failures } = await checkToastAlign(dir);
  console.log('尺寸\t類型\t寬\t密度\t訊息\t修好的差\t改壞後的差');
  for (const r of rows) console.log(`${r.size}\t${r.type}\t${r.width}\t${r.dsf}x\t${r.msg}\t${r.diff}\t${r.broken}`);
  for (const size of ['S', 'M']) {
    if (!rows.some((r) => r.size === size)) continue;
    const g = ranges(rows, size);
    console.log(`${size}：修好 ${g.fixedMin}～${g.fixedMax}px；改壞 ${g.brokenMin}～${g.brokenMax}px；門檻 ${LIMITS[size]}px`);
  }
  if (failures.length) {
    console.error(`toast 按鈕對齊檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(`toast 按鈕對齊檢查通過：${rows.length} 個組合，修好的都在門檻內，改壞的都超過門檻`);
}
