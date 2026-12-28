// DS 單元測試設定：與 mendesky-web（dashboard-app）的 karma 設定對齊，
// 讓 src/**/*.spec.ts 在本 repo 的 CI 跑。spec 只放本 repo，政策見 README「Spec 政策」。

// Jasmine 隨機順序的種子在這裡（Node 端）決定並印出：瀏覽器中途斷線或當掉時，種子也已經在開頭印好了。
// 重現某次的測試順序：帶同一個種子、跑當時同一個指令，例如 KARMA_SEED=<種子> npx ng test --watch=false；當時帶了 --include 就照樣帶。
// Jasmine 依載入順序給每個 describe／it 編號，再用種子加編號排序；換一台機器（例如 CI 的 Linux 對開發機的 macOS）
// 或增刪測試，同一個種子可能排出不同的順序。同一個程序（例如監看模式）每次重跑沿用同一個種子，重啟就換。
const jasmineSeed = process.env.KARMA_SEED || String(Math.floor(Math.random() * 100000));
console.log(`[karma] Jasmine random seed: ${jasmineSeed}（重現：KARMA_SEED=${jasmineSeed} 加上當時同一個指令；只保證同一台機器、同一份檔案）`);

// CI 不載入頁面裡的 HTML 報告（kjhtml）：有測試失敗時，報告會多出失敗內容、變高，把之後每條測試的畫面往下推，
// 量位置的測試（選單會不會翻到上方、拖曳排序）就跟著紅（2026-12-29 v0.26.1 CI：1 條偶發紅連帶紅 2 條）。
// GitHub Actions 會設 CI=true；本機沒設，照舊有 HTML 報告可以看
const isCI = !!process.env.CI;

module.exports = function (config) {
  config.set({
    basePath: '',
    frameworks: ['jasmine', '@angular-devkit/build-angular'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('karma-jasmine-html-reporter'),
      require('@angular-devkit/build-angular/plugins/karma'),
    ],
    client: {
      jasmine: { random: true, seed: jasmineSeed },
      clearContext: false,
    },
    jasmineHtmlReporter: {
      suppressAll: true,
    },
    reporters: isCI ? ['progress'] : ['progress', 'kjhtml'],
    browsers: ['ChromeHeadless'],
    customLaunchers: {
      ChromeHeadlessCI: {
        base: 'ChromeHeadless',
        flags: ['--no-sandbox'],
      },
    },
    // Chrome 第一次啟動偶爾超過預設的 60 秒（實測 3 次有 1 次），放寬並允許重連
    captureTimeout: 120000,
    browserDisconnectTolerance: 2,
    browserNoActivityTimeout: 120000,
    restartOnFileChange: true,
  });
};
