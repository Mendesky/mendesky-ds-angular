// toast 動作按鈕的字有沒有跟訊息的字垂直對齊：在範例網站（有載入 Noto Sans TC）量字的墨跡位置。
//
// 為什麼不放 Karma：Karma 沒載入 Noto Sans TC，每台機器的中文字型不同（見 src/app/shared/testing/text-layout.helpers.ts），
// 0.5px 等級的對齊量不準。範例網站的 preview-head 有載入這個字型。
//
// 量法：整個 toast 截一張圖，只在訊息、按鈕文字各自的範圍內找跟底色差很多的像素（字的墨跡），取最上、最下列的中點，
// （按鈕取文字本身的範圍，不取整顆按鈕：按鈕延伸到 toast 上下緣、左邊有分隔線，分隔線會被當成墨跡），
// 算「按鈕字中線 − 訊息字中線」（正數＝按鈕比較低）。等字型載入（document.fonts.ready）和進場動畫跑完才量。
// 字型：用訊息、按鈕實際的字重、字級、文字去載入 Noto Sans TC，確認真的載到才量；沒載到就失敗（後備字型量的數字沒有意義）。
// 字型從 Google Fonts 載入：CI 連不上 Google Fonts 時這一步會紅，訊息會寫明是字型沒載入。
// 只量 Chromium（macOS、Linux），Safari／iPhone 的 WebKit 沒量。
// 量桌機 1280 寬、手機 390 寬，1、2、3 倍螢幕密度，success、error、loading 三種，兩組純中文的訊息與按鈕文字，共 72 個組合。
// 每個組合量兩次：先量修好的樣子；再加一段樣式把這個尺寸改壞（見 BREAK），量第二次。
// 兩個判斷都成立才通過：
//   修好的：差的絕對值不超過 LIMITS（S 1.0、M 0.75）。
//   改壞的：跟同一組修好時配對，往預期方向多偏 MIN_SHIFT（0.75）以上。配不到同一組就失敗。
// 為什麼改壞的用成對比較：不同組之間，字點陣化的位置本來就差到 0.75px；同一組裡，這個修正固定讓字移動 1px。
// 用絕對門檻同時判斷修好、改壞，兩邊留不出 0.25px 的餘裕；分開判斷後，兩邊都留得出。
// 每組的修好、改壞、多偏多少都印出來，換主機、換瀏覽器版本時看得到落在哪裡。
//
// 門檻（數字見 PR 說明，macOS 與 CI 的 ubuntu-24.04 都量）：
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
    if (file !== dir && !file.startsWith(dir + path.sep)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** 修好的樣子：按鈕字與訊息字的差（絕對值）不能超過這個數 */
export const LIMITS = { S: 1.0, M: 0.75 };
/** 注入版：同一組改壞後，要往預期方向比修好時多偏這麼多，才算抓到 */
export const MIN_SHIFT = 0.75;
const STORIES = { S: 'process-toast--with-undo-small', M: 'process-toast--with-undo' };
const TEXTS = [['儲存失敗，請重試', '重試'], ['已刪除三筆資料', '復原']];
// 桌機 1280 寬、手機 390 寬。範例開了 stackMode（position: static，平台的 toast-container 也是這樣用），
// 量的是放在頁面流裡的 toast；固定在右下角或上方置中只差位置，不改 toast 裡面的上下排法。
// 手機寬是 Chromium 改窄視窗，不是 iPhone 的 WebKit。
const VIEWPORTS = [{ width: 1280, height: 720 }, { width: 390, height: 844 }];
const DSFS = [1, 2, 3];
/** 應該量到的組數：寫死，組合被刪少時檢查會失敗，不會照樣通過 */
export const EXPECTED = 72;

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
 *   S：行高蓋回 normal（等於拿掉這次的修正），按鈕字會往下偏（差變大）
 *   M：也加 line-height 1.4（「兩種尺寸統一一下」），按鈕字會往上偏（差變小）
 * 改壞後跟同一組修好時比：往預期方向多偏 MIN_SHIFT 以上才算抓到。
 * 注意：S 的改壞樣式是「把這次的修法（行高）拿掉」。以後改用別的方式修對齊，這裡要跟著改，否則會誤報。
 */
export const BREAK = {
  S: { css: '.toast--size-S .toast__action { line-height: normal !important; }', dir: 1 },
  M: { css: '.toast--size-M .toast__action { line-height: 1.4 !important; }', dir: -1 },
};

async function measure(page, dsf) {
  const boxes = await page.evaluate(() => {
    const R = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    // 按鈕只取文字本身的範圍：按鈕延伸到 toast 上下緣，左邊還有分隔線，整個按鈕的範圍會把分隔線當成字的墨跡
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('.toast__action'));
    const tr = range.getBoundingClientRect();
    return { toast: R(document.querySelector('.toast')), msg: R(document.querySelector('.toast__msg')), act: { x: tr.left, y: tr.top, w: tr.width, h: tr.height } };
  });
  const raw = await inkDiff(page, boxes, dsf);
  return raw === null ? null : +raw.toFixed(2);
}

/** 一組 = 同尺寸、同類型、同寬（裝置）、同倍率、同文字 */
const keyOf = (c) => `${c.size}|${c.type}|${c.width}|${c.dsf}|${c.msg}`;

/**
 * 量每個組合。先把修好的、改壞的各自收進以「組」為鍵的表，最後再一組一組配對判斷。
 * 回傳 { rows, failures, expected }：rows 每筆有修好的差 diff、改壞的差 broken、多偏了多少 shift
 */
export async function checkToastAlign(dir, { limits = LIMITS, minShift = MIN_SHIFT } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const browser = await chromium.launch();
  const fixed = new Map();
  const broken = new Map();
  const combos = [];
  const failures = [];
  try {
    for (const size of ['S', 'M'])
      for (const type of ['success', 'error', 'loading'])
        for (const vp of VIEWPORTS)
        for (const dsf of DSFS)
          for (const [msg, act] of TEXTS) {
            const combo = { size, type, width: vp.width, dsf, msg, act };
            combos.push(combo);
            const label = `${size}・${type}・${vp.width}寬・${dsf}x・「${msg}／${act}」`;
            const page = await browser.newPage({ viewport: vp, deviceScaleFactor: dsf });
            try {
              await page.goto(`${base}${STORIES[size]}&args=type:${type};duration:600000`);
              await page.waitForSelector('.toast__action', { timeout: 15000 });
              // 範例的選單沒列的值，Storybook 會退回預設值，畫出來是別的類型；先確認真的是要量的類型與尺寸
              if (!(await page.locator(`.toast--${type}.toast--size-${size}`).count())) {
                failures.push(`${label}：範例畫出來不是 ${size}・${type}，網址參數沒生效`);
                continue;
              }
              await page.evaluate(([m, a]) => {
                document.querySelector('.toast__msg').textContent = m;
                document.querySelector('.toast__action').textContent = a;
              }, [msg, act]);
              // 字型：用訊息、按鈕實際的字重、字級和文字去載入，確認載到的是 Noto Sans TC 而且狀態是 loaded。
              // 只看 document.fonts.check() 不夠：清單裡根本沒有這個字型時，它照規格回 true。
              const font = await page.evaluate(async () => {
                const want = (el) => { const cs = getComputedStyle(el); return { spec: `${cs.fontWeight} ${cs.fontSize} "Noto Sans TC"`, text: el.textContent }; };
                const out = [];
                for (const t of [want(document.querySelector('.toast__msg')), want(document.querySelector('.toast__action'))]) {
                  const faces = await document.fonts.load(t.spec, t.text);
                  const ok = faces.some((f) => f.family.replace(/["']/g, '') === 'Noto Sans TC' && f.status === 'loaded');
                  out.push({ spec: t.spec, faces: faces.length, ok });
                }
                await document.fonts.ready;
                return out;
              });
              const bad = font.filter((f) => !f.ok);
              if (bad.length) {
                failures.push(`${label}：Noto Sans TC 沒載入（${bad.map((f) => `${f.spec} 載到 ${f.faces} 個字型`).join('、')}），用後備字型量不準，不比對`);
                return { rows: [], failures, expected: EXPECTED };
              }
              // 等進場動畫跑完（不靠固定時間）。讀取中的轉圈會一直轉，不等它。
              await page.waitForFunction(
                () => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
                null,
                { timeout: 5000 },
              );
              const d = await measure(page, dsf);
              if (d !== null) fixed.set(keyOf(combo), d);
              await page.addStyleTag({ content: BREAK[size].css });
              await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
              const b = await measure(page, dsf);
              if (b !== null) broken.set(keyOf(combo), b);
            } catch (e) {
              failures.push(`${label}：量的時候出錯（${String(e.message ?? e).split('\n')[0]}）`);
            } finally {
              await page.close();
            }
          }
  } finally {
    await browser.close();
    server.close();
  }

  // 一組一組配對判斷；任一邊沒有這一組，直接失敗，不略過
  const rows = [];
  for (const c of combos) {
    const k = keyOf(c);
    const label = `${c.size}・${c.type}・${c.width}寬・${c.dsf}x・「${c.msg}／${c.act}」`;
    if (!fixed.has(k)) { failures.push(`${label}：修好的樣子沒量到（找不到字的墨跡或沒畫出來）`); continue; }
    if (!broken.has(k)) { failures.push(`${label}：改壞的樣子找不到同一組，無法比對`); continue; }
    const diff = fixed.get(k);
    const brk = broken.get(k);
    const shift = +((brk - diff) * BREAK[c.size].dir).toFixed(2);
    rows.push({ ...c, diff, broken: brk, shift });
    if (Math.abs(diff) > limits[c.size]) failures.push(`${label}：按鈕字比訊息字${diff > 0 ? '低' : '高'} ${Math.abs(diff)}px，超過 ${limits[c.size]}px`);
    if (shift < minShift) failures.push(`${label}：故意改壞後只往預期方向多偏 ${shift}px（修好 ${diff}、改壞 ${brk}），不到 ${minShift}px，抓不到壞掉的樣子`);
  }
  // 改壞的表裡多出修好的表沒有的組，也算配對失敗
  for (const k of broken.keys()) if (!fixed.has(k)) failures.push(`改壞的樣子多出一組沒有對應的修好樣子：${k}`);
  if (combos.length !== new Set(combos.map(keyOf)).size) failures.push('組合的鍵有重複，配對不可靠');
  if (combos.length !== EXPECTED) failures.push(`量了 ${combos.length} 組，應該是 ${EXPECTED} 組`);
  if (rows.length !== EXPECTED) failures.push(`配對成功 ${rows.length} 組，應該是 ${EXPECTED} 組`);
  return { rows, failures, expected: EXPECTED };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = process.argv[2] ?? path.join(repo, 'storybook-static');
  const { rows, failures } = await checkToastAlign(dir);
  console.log('尺寸\t類型\t寬\t密度\t訊息\t修好的差\t改壞後的差\t往預期方向多偏');
  for (const r of rows) console.log(`${r.size}\t${r.type}\t${r.width}\t${r.dsf}x\t${r.msg}\t${r.diff}\t${r.broken}\t${r.shift}`);
  for (const size of ['S', 'M']) {
    const g = rows.filter((r) => r.size === size);
    if (!g.length) continue;
    const abs = g.map((r) => Math.abs(r.diff));
    const sh = g.map((r) => r.shift);
    console.log(`${size}：修好 ${Math.min(...abs)}～${Math.max(...abs)}px（門檻 ${LIMITS[size]}）；改壞後多偏 ${Math.min(...sh)}～${Math.max(...sh)}px（至少 ${MIN_SHIFT}）`);
  }
  if (failures.length) {
    console.error(`toast 按鈕對齊檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    // 用 exitCode 而不是 process.exit：輸出接到管線時，process.exit 會截斷還沒寫完的訊息（跟 check-docs 一樣）
    process.exitCode = 1;
  } else {
    console.log(`toast 按鈕對齊檢查通過：${rows.length} 組全部配對；修好的都在門檻內，改壞的都往預期方向多偏 ${MIN_SHIFT}px 以上`);
  }
}
