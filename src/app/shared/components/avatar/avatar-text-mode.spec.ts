import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AvatarComponent, AvatarClass, AvatarSize, AvatarTextMode } from './avatar.component';

@Component({
  standalone: true,
  imports: [AvatarComponent],
  template: `<app-avatar [propClass]="propClass" [size]="size" [src]="src" [text]="text" [textMode]="textMode"
                         [clickable]="clickable" [ariaLabel]="ariaLabel"></app-avatar>`,
})
class HostComponent {
  propClass: AvatarClass = 'Text';
  size: AvatarSize = 44;
  src = '';
  text = '王小明';
  textMode: AvatarTextMode = 'lastTwo';
  clickable = false;
  ariaLabel = '';
}

const SIZES: AvatarSize[] = [28, 36, 44, 56, 64, 96, 128, 240];
/** 一個字的字級（現況，28 跟著外層字級）與兩個字的字級（2026-12-03 使用者決定的「建議」欄） */
const ONE_CHAR_PX: Record<number, number | null> = { 28: null, 36: 16, 44: 20, 56: 20, 64: 24, 96: 36, 128: 50, 240: 75 };
const TWO_CHARS_PX: Record<number, number> = { 28: 11, 36: 13, 44: 16, 56: 21, 64: 24, 96: 36, 128: 48, 240: 90 };
/** 載入會失敗的照片：解不開的圖片資料（不發網路請求，範例網站的冒煙測試也不會看到 404） */
const MISSING_SRC = 'data:image/png;base64,AAAA';

/** 一張真的照片（畫布畫的 PNG），不連外部網路 */
function photoUrl(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(0, 0, 8, 8);
  return c.toDataURL('image/png');
}

describe('AvatarComponent — 取最後兩個字（textMode）與照片退回文字', () => {
  let fixture: ComponentFixture<HostComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const root = () => el().querySelector('.avatar-root') as HTMLElement;
  const label = () => el().querySelector('.avatar-label') as HTMLElement | null;
  const img = () => el().querySelector('img.avatar-img') as HTMLImageElement | null;
  const avatar = () => fixture.debugElement.children[0].componentInstance as AvatarComponent;

  function render(patch: Partial<HostComponent>): void {
    fixture = TestBed.createComponent(HostComponent);
    Object.assign(fixture.componentInstance, patch);
    fixture.detectChanges();
  }

  /** 等照片載完或載入失敗 */
  async function settle(): Promise<void> {
    for (let i = 0; i < 200 && avatar().imgState() === 'loading'; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    fixture.detectChanges();
  }

  beforeEach(() => TestBed.configureTestingModule({ imports: [HostComponent] }));

  describe('畫面上的字', () => {
    it('預設 first：「王小明」顯示「王」（既有用法不變）', () => {
      render({ textMode: 'first' });
      expect(label()!.textContent!.trim()).toBe('王');
    });

    it('lastTwo：「王小明」顯示「小明」', () => {
      render({});
      expect(label()!.textContent!.trim()).toBe('小明');
    });

    it('lastTwo：「+3」整段顯示，字級用一個字的那一組', () => {
      render({ text: '+3' });
      expect(label()!.textContent!.trim()).toBe('+3');
      expect(root().classList.contains('avatar--two-chars')).toBeFalse();
    });

    it('lastTwo：空字串是空的圓，大小照 size', () => {
      render({ text: '' });
      expect(label()!.textContent!.trim()).toBe('');
      const r = root().getBoundingClientRect();
      expect([r.width, r.height]).toEqual([44, 44]);
    });
  });

  describe('字級', () => {
    for (const size of SIZES) {
      it(`${size}：兩個字用 ${TWO_CHARS_PX[size]}px`, () => {
        render({ size, text: '陳安安' });
        expect(getComputedStyle(label()!).fontSize).toBe(`${TWO_CHARS_PX[size]}px`);
      });

      it(`${size}：一個字的字級沒變（lastTwo 只有一個字、first 都一樣）`, () => {
        for (const patch of [{ text: '林', textMode: 'lastTwo' as const }, { text: '王小明', textMode: 'first' as const }]) {
          render({ size, ...patch });
          const want = ONE_CHAR_PX[size];
          const fs = getComputedStyle(label()!).fontSize;
          // 28 寫的是 1em：跟著外層字級，量起來等於外層的字級
          expect(fs).toBe(want === null ? getComputedStyle(el()).fontSize : `${want}px`);
        }
      });

      it(`${size}：兩個字放得進圓裡（四個角都在圓內、沒有超出寬度），中文和英文縮寫都量`, () => {
        for (const text of ['陳安安', 'Will Moore']) {
          render({ size, text });
          const inner = el().querySelector('.avatar-text-inner') as HTMLElement;
          expect(inner.scrollWidth).withContext(`${text} 寬度`).toBeLessThanOrEqual(inner.clientWidth);
          const c = root().getBoundingClientRect();
          const t = label()!.getBoundingClientRect();
          const cx = c.left + c.width / 2;
          const cy = c.top + c.height / 2;
          const radius = c.width / 2;
          for (const [x, y] of [[t.left, t.top], [t.right, t.top], [t.left, t.bottom], [t.right, t.bottom]]) {
            expect(Math.hypot(x - cx, y - cy)).withContext(`${text} 角 (${x},${y})`).toBeLessThanOrEqual(radius);
          }
        }
      });
    }
  });

  describe('報讀', () => {
    it('lastTwo、不可點擊：頭像念完整名字（role="img"），畫面上的兩個字不念', () => {
      render({});
      expect(root().getAttribute('role')).toBe('img');
      expect(root().getAttribute('aria-label')).toBe('王小明');
      expect(label()!.getAttribute('aria-hidden')).toBe('true');
    });

    it('有設 ariaLabel 時，名稱用 ariaLabel', () => {
      render({ ariaLabel: '王小明的頭像' });
      expect(root().getAttribute('aria-label')).toBe('王小明的頭像');
    });

    it('first、不可點擊：照舊念畫面上的字（沒有 role、沒有名稱、字不隱藏）', () => {
      render({ textMode: 'first' });
      expect(root().hasAttribute('role')).toBeFalse();
      expect(root().hasAttribute('aria-label')).toBeFalse();
      expect(label()!.hasAttribute('aria-hidden')).toBeFalse();
    });

    it('lastTwo、可點擊：名稱在按鈕上（沒給 ariaLabel 用完整名字），不加 role="img"', () => {
      render({ clickable: true });
      const btn = el().querySelector('button')!;
      expect(btn.getAttribute('aria-label')).toBe('王小明');
      expect(btn.hasAttribute('role')).toBeFalse();
    });

    it('照片頭像有給 text、不可點擊：念完整名字；照片的 alt 是空字串', async () => {
      render({ propClass: 'Thumb', src: photoUrl() });
      await settle();
      expect(root().getAttribute('role')).toBe('img');
      expect(root().getAttribute('aria-label')).toBe('王小明');
      expect(img()!.getAttribute('alt')).toBe('');
    });

    it('照片頭像沒給 text：照舊沒有名稱', () => {
      render({ propClass: 'Thumb', src: photoUrl(), text: '' });
      expect(root().hasAttribute('role')).toBeFalse();
      expect(root().hasAttribute('aria-label')).toBeFalse();
    });
  });

  describe('照片退回文字（Thumb 有給 text）', () => {
    it('沒有 src：顯示文字，沒有照片', () => {
      render({ propClass: 'Thumb', src: '' });
      expect(img()).toBeNull();
      expect(label()!.textContent!.trim()).toBe('小明');
    });

    it('照片載入失敗：改顯示文字，不出現破圖', async () => {
      render({ propClass: 'Thumb', src: MISSING_SRC });
      await settle();
      expect(avatar().imgState()).toBe('error');
      expect(img()).toBeNull();
      expect(label()!.textContent!.trim()).toBe('小明');
    });

    it('載入中：先顯示文字，照片疊在上面而且透明；載完後換成照片、文字拿掉', async () => {
      render({ propClass: 'Thumb', src: photoUrl() });
      expect(label()!.textContent!.trim()).toBe('小明');
      expect(getComputedStyle(img()!).opacity).toBe('0');
      await settle();
      expect(avatar().imgState()).toBe('loaded');
      expect(label()).toBeNull();
      expect(getComputedStyle(img()!).opacity).toBe('1');
    });

    it('換網址：重新等載入，這段期間先顯示文字', async () => {
      render({ propClass: 'Thumb', src: MISSING_SRC });
      await settle();
      fixture.componentInstance.src = photoUrl();
      fixture.detectChanges();
      expect(avatar().imgState()).toBe('loading');
      expect(label()!.textContent!.trim()).toBe('小明');
      await settle();
      expect(avatar().imgState()).toBe('loaded');
      expect(label()).toBeNull();
    });

    it('first 模式也會退回：顯示第一個字', () => {
      render({ propClass: 'Thumb', src: '', textMode: 'first' });
      expect(label()!.textContent!.trim()).toBe('王');
    });

    for (const size of SIZES) {
      it(`${size}：照片和文字一樣大（寬高都是 ${size}）`, async () => {
        render({ propClass: 'Thumb', size, src: '' });
        const textBox = (el().querySelector('.avatar-text-inner') as HTMLElement).getBoundingClientRect();
        render({ propClass: 'Thumb', size, src: photoUrl() });
        await settle();
        const imgBox = img()!.getBoundingClientRect();
        expect([textBox.width, textBox.height]).toEqual([size, size]);
        expect([imgBox.width, imgBox.height]).toEqual([size, size]);
      });
    }

    it('沒給 text：照舊一直顯示照片（載入失敗也不換）', async () => {
      render({ propClass: 'Thumb', src: MISSING_SRC, text: '' });
      await settle();
      expect(img()).not.toBeNull();
      expect(label()).toBeNull();
    });
  });
});
