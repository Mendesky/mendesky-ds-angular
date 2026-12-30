# CLAUDE.md

給在這個 repo 工作的 AI 協作工具（例如 Claude Code）讀的規則。

## WCAG 自查

改動顏色、尺寸、狀態、互動之前，先照本體貢獻指南的「[WCAG 自查](https://github.com/Mendesky/mendesky-ds/blob/main/site/guide/contributing.md#wcag-自查)」清單算過，再動手。

- 提方案、做並排圖給人看之前也一樣：先算，數字標在圖上。
- 結果寫進 PR 說明的「WCAG 自查」段。PR 範本有這一段，必填；沒改到上面這些，寫「不適用」並說明理由。
- 要算哪些狀態、門檻多少、原本就不合格的怎麼標，都照那一段。這裡不另外記一份，清單只有本體那一份正本。

## 協作流程

- **commit**：格式 `[TAG] short description in English`，TAG 常用 `[ADD]`、`[UPDATE]`、`[FIX]`、`[REMOVE]`、`[REFACTOR]`、`[DOCS]`。訊息不加 `Co-Authored-By`，工具預設要加也不加。
- **不直接改 `main`**：從最新的 `main` 開分支，一個用途一個 PR。
- **先測試再開 PR**：先在本機跑過這次改動用得到的檢查，結果寫進 PR 說明的「驗證」段。沒跑的也寫明。
- **開 PR 後必送審**：開 PR 或推上修正後，交給另一個獨立的 session 或 agent 審查，不自己審。有 `pr-review` skill 就用它，審查深度照它的規定：只改 `.md` 說明文件時逐行讀，其他改動分面向審，修正後只審新的 commit。草稿 PR 等轉成正式 PR 再送。
- **合併條件**：審查通過、審到的 commit 就是 PR 最新的 commit、CI 全部跑完而且全綠、沒有衝突。缺一項就不合併。維護者自己的 session 在條件都成立時直接合併、打正式版，不用每次問；這是維護者給的常設授權。其他人的 session 等維護者決定；分不出自己是不是維護者的 session，就當成其他人的。
- **先停下來問維護者**：這一版移除公開元件、改變既有屬性的意義、要發布的內容跟審過的不一樣，或同時有別的 PR 要排合併順序。
- **版號 tag 推出去就不能移動或刪除**：正式版（`vX.Y.Z`）的合併與打 tag 分兩道指令：先確認 PR 已合併、拿到合併 commit，再對那個 commit 打 tag。預發布版（`vX.Y.Z-beta.N`）在合併前打在 PR 分支的 commit 上，給使用端先試裝；要換內容就打下一個 N。
- **合併後收尾**：更新任務卡、寫工作日誌，再刪掉自己建立的 worktree。刪之前確認沒有未提交或未推送的內容，也沒有其他 session 在用；有被 git 忽略但還需要的檔案就先保留，並說明原因。不強制刪除，不動別人的 worktree；刪 branch 要維護者同意。
- **這是公開的 repo**：程式、文件、commit、PR 說明都不寫業務內容、客戶或個人資料、內部網址與帳密。業務內容的範圍見本體貢獻指南「[不放業務內容](https://github.com/Mendesky/mendesky-ds/blob/main/site/guide/contributing.md#不放業務內容)」。
