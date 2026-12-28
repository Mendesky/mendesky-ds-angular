// DS 單元測試設定：與 mendesky-web（dashboard-app）的 karma 設定對齊，
// 讓 src/**/*.spec.ts 在本 repo 的 CI 跑。spec 只放本 repo，政策見 README「Spec 政策」。

// Jasmine 隨機順序的種子在這裡（Node 端）決定並印出：瀏覽器中途斷線或當掉時，種子也已經在開頭印好了。
// 想照某次的順序重跑：帶同一個種子、跑當時同一個指令，例如 KARMA_SEED=<種子> npx ng test --watch=false；當時帶了 --include 就照樣帶。
// 不保證一定排出同一個順序：Angular 找測試檔時不排序（fast-glob 平行讀目錄，回傳的順序不固定），
// Jasmine 依載入順序給每個 describe／it 編號，再用種子加編號排序。同一台機器、同一份檔案多半排得一樣，但不保證；
// 換一台機器（例如 CI 的 Linux 對開發機的 macOS）或增刪測試，更可能不同。
// 同一個程序（例如監看模式）每次重跑沿用同一個種子，重啟就換。
const jasmineSeed = process.env.KARMA_SEED || String(Math.floor(Math.random() * 100000));
console.log(`[karma] Jasmine random seed: ${jasmineSeed}（想照這次的順序重跑：KARMA_SEED=${jasmineSeed} 加上當時同一個指令；多半排得一樣，但不保證）`);

module.exports = function (config) {
  // 單次執行（--watch=false，CI 就是這樣跑）不載入頁面裡的 HTML 報告（kjhtml）：有測試失敗時，報告會多出失敗內容、變高，
  // 把之後每條測試的畫面往下推，量位置的測試（選單會不會翻到上方、拖曳排序）就跟著紅（2026-12-29 v0.26.1 CI：1 條偶發紅連帶紅 2 條）。
  // 用「是不是單次執行」判斷，不用 CI 環境變數：本機照 CI 的指令重跑，測試頁的版面就跟 CI 一樣，不必另外記得帶 CI=true。
  // 監看模式（npx ng test）照舊有 HTML 報告可以看；這時版面跟 CI 不同，要重現 CI 量位置的失敗，用單次執行。
  // config.singleRun 是 Angular 依 --watch 帶進來的，Karma 在呼叫這個函式之前就設好了
  const singleRun = config.singleRun === true;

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
    reporters: singleRun ? ['progress'] : ['progress', 'kjhtml'],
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
