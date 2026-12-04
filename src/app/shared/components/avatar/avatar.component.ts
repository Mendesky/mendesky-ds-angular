import { Component, Input, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IconComponent } from '../icon/icon.component';
import { AvatarTextMode, avatarDisplayText } from './avatar-text';

export type { AvatarTextMode } from './avatar-text';
export type AvatarClass = 'Thumb' | 'Text' | 'Icon';
export type AvatarSize = 28 | 36 | 44 | 56 | 64 | 96 | 128 | 240;

@Component({
  selector: 'app-avatar',
  standalone: true,
  imports: [CommonModule, IconComponent],
  templateUrl: './avatar.component.html',
  styleUrls: ['./avatar.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarComponent {
  /** 顯示類型：Thumb 照片 / Text 文字 / Icon 圖示 */
  @Input() propClass: AvatarClass = 'Text';

  /** 尺寸（px）：28 | 36 | 44 | 56 | 64 | 96 | 128 | 240 */
  @Input() size: AvatarSize = 44;

  /** Thumb 用：圖片 URL。換網址時重新等照片載入。 */
  @Input()
  set src(value: string) {
    const next = value ?? '';
    if (next !== this._src) this.imgState.set('loading');
    this._src = next;
  }
  get src(): string {
    return this._src;
  }
  private _src = '';

  /**
   * Text 用：完整名字，依 textMode 取字顯示。
   * Thumb 也可以給：沒有 src、照片還在載入或載入失敗時，改顯示這段文字。
   */
  @Input() text: string = '';

  /** 取哪幾個字：'first' 第一個字（預設）／'lastTwo' 最後兩個字（有英文單字時取第一個和最後一個英文單字的字首），規則見 avatar-text.ts */
  @Input() textMode: AvatarTextMode = 'first';

  /** Icon 用：icon 名稱（對應 icon registry） */
  @Input() iconName: string = 'User';

  /** 可點擊：根元素改為 <button>（鍵盤可聚焦、Enter／空白鍵觸發），並啟用 hover / active 效果。點擊綁在外層 (click) 即可 */
  @Input() clickable: boolean = false;

  /** 給報讀軟體的名稱；未提供時用 text。可點擊時是按鈕的名稱；不可點擊、而且頭像念完整名字時（見 namedImage）是頭像的名稱，其他不可點擊的頭像不用它（照片頭像沒給 text 時也一樣）。 */
  @Input() ariaLabel: string = '';

  /** 自訂背景色（Text / Icon 模式，以及 Thumb 改顯示文字時），有值時覆蓋 SCSS 預設色 */
  @Input() bgColor: string = '';

  /** 照片的載入狀態：loading 還沒載完（含沒有網址）／loaded 載完／error 載入失敗 */
  readonly imgState = signal<'loading' | 'loaded' | 'error'>('loading');

  /** Thumb 有給 text：照片不在時改顯示文字 */
  get thumbFallback(): boolean {
    return this.propClass === 'Thumb' && !!this.text;
  }

  /** 顯示照片：沒給 text 時照舊一直顯示；有給 text 時，有網址而且沒載入失敗才顯示（載完前透明，疊在文字上面） */
  get showImg(): boolean {
    if (this.propClass !== 'Thumb') return false;
    if (!this.thumbFallback) return true;
    return !!this.src && this.imgState() !== 'error';
  }

  /** 照片疊在文字上、還沒載完：先透明 */
  get imgPending(): boolean {
    return this.thumbFallback && this.imgState() !== 'loaded';
  }

  /** 顯示文字：Text 一直顯示；Thumb 有給 text、照片還沒載完或載入失敗時顯示 */
  get showText(): boolean {
    return this.propClass === 'Text' || (this.thumbFallback && this.imgState() !== 'loaded');
  }

  /** 畫面上的字 */
  get displayText(): string {
    return avatarDisplayText(this.text, this.textMode);
  }

  /** 畫面上是兩個字（用「+」開頭的溢出計數不算）：字級換成兩個字的那一組 */
  get twoChars(): boolean {
    const t = this.displayText;
    return !t.startsWith('+') && Array.from(t).length === 2;
  }

  /**
   * 不可點擊時，頭像本身有名稱、念完整名字（role="img"），畫面上的字不念：
   * lastTwo 的文字頭像（只念「小明」聽不出是誰），以及有給 text 的照片頭像。
   * 'first' 的文字頭像照舊念畫面上的字。可點擊時名稱在按鈕上。
   */
  get namedImage(): boolean {
    if (this.clickable || !this.text) return false;
    return this.thumbFallback || (this.propClass === 'Text' && this.textMode === 'lastTwo');
  }

  get accessibleName(): string {
    return this.ariaLabel || this.text;
  }

  get rootClass(): string {
    let cls = `avatar-root avatar--${this.size} avatar--${this.propClass.toLowerCase()}`;
    if (this.showText && this.twoChars) cls += ' avatar--two-chars';
    if (this.clickable) cls += ' avatar--clickable';
    return cls;
  }

  /**
   * 照片載完：等解碼完才換掉文字。Safari 的 load 事件可能比大張照片畫上畫面早，
   * 這時就拿掉文字，圓會空白閃一下。解碼途中換了網址，就不算這張載完。
   * 解碼失敗（瀏覽器不支援這種格式的解碼）時照樣換成照片：load 已經成功，瀏覽器畫得出來。
   */
  onImgLoad(event?: Event): void {
    const img = event?.target as HTMLImageElement | null | undefined;
    if (!img || typeof img.decode !== 'function') {
      this.imgState.set('loaded');
      return;
    }
    const src = this._src;
    const done = () => {
      if (this._src === src) this.imgState.set('loaded');
    };
    img.decode().then(done, done);
  }

  onImgError(): void {
    this.imgState.set('error');
  }

  /** 依 size 對應 Icon 大小（px） */
  get iconSize(): number {
    const map: Record<number, number> = {
      28: 16, 36: 24, 44: 28, 56: 28, 64: 32, 96: 40, 128: 54, 240: 80,
    };
    return map[this.size] ?? Math.round(this.size * 0.55);
  }

  /** 依 iconSize 對應最接近的標準 size 字串 */
  get iconSizeStr(): '12' | '16' | '24' | '32' | '36' | '48' {
    const px = this.iconSize;
    if (px <= 14) return '12';
    if (px <= 20) return '16';
    if (px <= 28) return '24';
    if (px <= 34) return '32';
    if (px <= 42) return '36';
    return '48';
  }
}
