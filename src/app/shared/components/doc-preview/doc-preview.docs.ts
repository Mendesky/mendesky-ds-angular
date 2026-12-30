import type { ComponentApi } from '../../../../docs/component-doc';

export const docPreviewDoc: ComponentApi = {
  id: 'doc-preview',
  selector: 'app-doc-preview',
  summary: 'docs: DocPreviewItem[]（必填）· startIndex · (closed) · PDF 走 pdfjs 渲染、其餘走圖片 · ESC 關閉 · 納入 ModalStackService',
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
      desc: '按 Esc 或點背景後，0.3 秒的淡出播完才發出，只發一次。父層收到後一定要把元件移除。系統開了「減少動態」時不播淡出，立刻發出',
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
      content: '開啟淡入 0.45 秒，關閉淡出 0.3 秒。淡出途中 Esc、點背景、左右鍵、切換、下載都不作用；元件還算在 modal 堆疊裡，再按一次 Esc 不會關到底下的視窗。',
    },
    {
      type: 'warn',
      content: '父層自己把元件移除時（例如檔案被刪掉、換到別筆資料），畫面會立刻消失，沒有淡出，也不會發出 closed。',
    },
    {
      type: 'info',
      content: 'app-doc-preview 內部注入 ModalStackService 登記自己，所以它算在 modal 堆疊裡：ESC 只關最上層、開啟時外層 modal 不會同時被關。',
    },
  ],
};
