import type { ComponentApi } from '../../../../docs/component-doc';

export const docPreviewDoc: ComponentApi = {
  id: 'doc-preview',
  selector: 'app-doc-preview',
  summary: 'docs: DocPreviewItem[]（必填）· startIndex · (closed) · PDF 走 pdfjs 渲染、其餘走圖片 · ESC 關閉 · 焦點留在檢視視窗裡、關閉後還回去 · 納入 ModalStackService',
  props: [
    {
      name: 'docs',
      type: 'DocPreviewItem[]',
      default: '[]',
      desc: "必填（@Input({ required: true })）。DocPreviewItem = { name: string; url: string; mimeType?: string }。有帶 mimeType 時以 mimeType === 'application/pdf' 判定；沒帶時退回看檔名是否結尾 .pdf",
    },
    {
      name: 'startIndex',
      type: 'number',
      default: '0',
      desc: '初始顯示第幾份。多份預覽時從使用者點的那一份開啟',
    },
    {
      name: '(closed)',
      type: 'EventEmitter<void>',
      desc: '按 Esc 或點背景時當場發出。父層收到後把元件移除，淡出由元件自己播完',
      isOutput: true,
    },
  ],
  usage: [
    {
      label: '單份 PDF',
      code: `@if (previewDoc()) {
  <app-doc-preview
    [docs]="[{ name: previewDoc()!.name, url: previewDoc()!.url }]"
    (closed)="previewDoc.set(null)"
  />
}`,
    },
    {
      label: '多份、從點擊的那份開啟',
      code: `@if (previewOpen()) {
  <app-doc-preview
    [docs]="attachments()"
    [startIndex]="clickedIndex()"
    (closed)="previewOpen.set(false)"
  />
}`,
    },
  ],
  usageNotes: [
    {
      type: 'info',
      content: '鍵盤操作：打開後焦點移到文件內容，上下鍵、Page Down、空白鍵可以捲動；Tab、Shift+Tab 在文件內容、「上一份」「下一份」「下載文件」之間循環，不會跑到底下的視窗；左右方向鍵換上一份、下一份；換到第一份或最後一份、剛按的那顆停用時，焦點移到文件內容。Esc 關閉。關閉後焦點回到打開它的按鈕，不等淡出播完；那個按鈕已經不在頁面上時就不移動焦點。Safari 用滑鼠點按鈕不會給它焦點，所以用滑鼠打開的，關閉後焦點不會落在那顆按鈕上。',
    },
    {
      type: 'info',
      content: '報讀軟體會念出這是對話視窗，名稱用目前這一份的 name，所以 name 要傳使用者看得懂的檔名。',
    },
    {
      type: 'info',
      content: '開啟淡入 0.45 秒，關閉淡出 0.3 秒。淡出途中畫面不能操作，但可以馬上打開另一份；再按 Esc 不會關到底下的視窗。系統開了「減少動態」時直接開、直接關。淡出要使用端在 app.config 的 providers 加 { provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }（從 @angular/platform-browser 匯入），沒加就直接消失。這是整個應用程式的設定：設成 false 後，每種元件的樣式第一次用到就一直留在頁面上（數量以元件種類為上限）。淡出的 0.3 秒裡畫面還在頁面上，點不到、報讀軟體讀不到；自動測試用 .doc-preview-overlay 判斷有沒有關閉時，要排除 .ds-overlay-leaving。',
    },
    {
      type: 'info',
      content: 'app-doc-preview 內部注入 ModalStackService 登記自己，所以它算在 modal 堆疊裡：ESC 只關最上層、開啟時外層 modal 不會同時被關。',
    },
  ],
};
