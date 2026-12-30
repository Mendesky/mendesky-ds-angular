// 通路圖示：強制色彩（作業系統的高對比模式）時，在範例網站上讀截圖的像素。
//
// 為什麼不放 Karma：Karma 開不了強制色彩。
//
// 量的範例：channel-icon--states（三種狀態 × 兩種管道），每一格查：
//   「有」：色塊是實心，角落以外的底是系統文字色，圖形是系統底色。
//   「沒有」「未設定」：有 1px 外框，底是系統底色，圖形用系統文字色照樣畫出來。
//   圖形跟色塊的底要分得出來（對比 ≥ 3:1），不是只剩一個空框。
// 格數寫死在 EXPECTED_CELLS：範例被刪少時檢查會失敗，不會照樣通過。
//
// 用法：node scripts/check-channel-icon.mjs [storybook-static 目錄] [--break CSS]
//   --break 是故障注入用：開頁後加一段樣式把圖示改壞，確認這支會失敗。
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

export const EXPECTED_CELLS = 6;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

function serve(dir) {
  const server = createServer((req, res) => {
    let file = path.join(dir, decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (file !== dir && !file.startsWith(dir + path.sep)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** 一格的問題。c：state、edge（外框）、bg（色塊的底）、glyph（圖形）、page（頁面的底），顏色都是 [r, g, b] */
export function problems(c) {
  const lum = ([r, g, b]) => [r, g, b].reduce((n, v, i) => {
    const s = v / 255;
    return n + [0.2126, 0.7152, 0.0722][i] * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
  }, 0);
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const out = [];
  if (contrast(c.edge, c.page) < 3) out.push('看不到色塊的外框');
  if (contrast(c.glyph, c.bg) < 3) out.push('圖形跟色塊的底分不出來');
  const solid = contrast(c.bg, c.page) >= 3;
  if (c.state === 'on' && !solid) out.push('「有」要是實心色塊');
  if (c.state !== 'on' && solid) out.push('「沒有」「未設定」只能有外框，不能是實心色塊');
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const at = args.indexOf('--break');
  const css = at >= 0 ? args.splice(at, 2)[1] : '';
  const dir = path.resolve(args[0] ?? 'storybook-static');
  const server = await serve(dir);
  const browser = await chromium.launch();
  const failed = [];
  let cells = 0;
  try {
    const page = await browser.newPage({ forcedColors: 'active', deviceScaleFactor: 4 });
    await page.goto(`http://127.0.0.1:${server.address().port}/iframe.html?id=channel-icon--states&viewMode=story`);
    await page.locator('app-channel-icon').first().waitFor();
    if (css) await page.addStyleTag({ content: css });
    for (const icon of await page.locator('app-channel-icon').all()) {
      const name = (await icon.innerText()).trim();
      const state = name.endsWith('：有') ? 'on' : 'off';
      const box = await icon.locator('.ds-channel-icon').boundingBox();
      const pad = 2;
      const shot = await page.screenshot({ clip: { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 } });
      const px = await page.evaluate(async ({ b64, pad }) => {
        const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const cv = new OffscreenCanvas(img.width, img.height);
        const g = cv.getContext('2d');
        g.drawImage(img, 0, 0);
        const at = (x, y) => Array.from(g.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3));
        const k = 4;
        const w = img.width;
        const mid = w / 2;
        const bg = at((pad + 2) * k, mid);
        // 圖形：色塊中間 60% 裡，跟底差最多的顏色
        let glyph = bg;
        let most = 0;
        for (let y = w * 0.2; y < w * 0.8; y += 1) {
          for (let x = w * 0.2; x < w * 0.8; x += 1) {
            const c = at(x, y);
            const d = c.reduce((n, v, i) => n + Math.abs(v - bg[i]), 0);
            if (d > most) [most, glyph] = [d, c];
          }
        }
        return { page: at(1, 1), edge: at((pad + 0.5) * k, mid), bg, glyph };
      }, { b64: shot.toString('base64'), pad });
      cells += 1;
      for (const p of problems({ state, ...px })) failed.push(`${name}：${p}（外框 ${px.edge}，底 ${px.bg}，圖形 ${px.glyph}）`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (cells !== EXPECTED_CELLS) failed.push(`量到 ${cells} 格，應該是 ${EXPECTED_CELLS} 格`);
  if (failed.length) {
    console.error(`通路圖示檢查失敗（${failed.length} 項）：\n${failed.map((f) => `  - ${f}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`通路圖示檢查通過：強制色彩 ${cells} 格，「有」是實心色塊，其他只有外框，圖形都看得到`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
