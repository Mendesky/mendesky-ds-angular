import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LabelComponent } from '../label/label.component';
import { ButtonComponent } from './button.component';
import { emulateStateCascade } from '../../testing/state-cascade';

/**
 * 灰底按鈕（2026-12-31 使用者選 B）：白字，淺色的底深一階；帶說明時標題和說明也是白字。
 * 原本字對底色只有 3.70:1，說明只有 1.34:1。停用、載入中、其他灰色按鈕（tonal、outlined、ghost）不變。
 */
const WHITE = 'rgb(255, 255, 255)';
const rgb = (s: string): number[] => (s.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
const lum = (s: string): number => {
  const [r, g, b] = rgb(s).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

@Component({
  standalone: true,
  imports: [ButtonComponent, LabelComponent],
  template: `
    <app-button data-testid="plain" variant="filled" color="neutral" text="匯入資料"></app-button>
    <app-button data-testid="desc" variant="filled" color="neutral" text="匯入資料" description="覆蓋目前的內容" shortcut="⌘⇧I"></app-button>
    <app-button data-testid="labels" variant="filled" color="neutral" text="匯入資料"
      [leftLabel]="{ text: '透明', color: 'Transparent' }" [centerLabel]="{ text: '灰框', color: 'GreyOutline' }" [rightLabel]="{ text: '白底', color: 'White' }"></app-button>
    <app-button data-testid="numbered" variant="filled" color="neutral">
      <app-label text="淺字" color="LightWhite" [showNumberedList]="true"></app-label>
      <app-label text="白底" color="White" [showNumberedList]="true"></app-label>
    </app-button>
    <app-button data-testid="labels-off" variant="filled" color="neutral" text="匯入資料" [leftLabel]="{ text: '透明', color: 'Transparent' }" [disabled]="true"></app-button>
    <app-button data-testid="off" variant="filled" color="neutral" text="匯入資料" description="覆蓋目前的內容" [disabled]="true"></app-button>
    <app-button data-testid="soft-off" variant="filled" color="neutral" text="匯入資料" description="覆蓋目前的內容" [disabled]="true" [clickableWhenDisabled]="true"></app-button>
    <app-button data-testid="primary-off" variant="filled" color="primary" text="匯入資料" description="覆蓋目前的內容" [disabled]="true"></app-button>
    <app-button data-testid="busy" variant="filled" color="neutral" text="匯入資料" description="覆蓋目前的內容" [loading]="true"></app-button>
    <app-button data-testid="primary-busy" variant="filled" color="primary" text="匯入資料" description="覆蓋目前的內容" [loading]="true"></app-button>
  `,
})
class HostComponent {}

describe('灰底按鈕：白字、底色深一階', () => {
  let fixture: ComponentFixture<HostComponent>;
  let restore: () => void;
  const btn = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(`[data-testid="${id}"] button`)!;
  const STATES: string[][] = [[], ['st-hover'], ['st-active'], ['st-hover', 'st-active']];
  const set = (el: HTMLElement, states: string[]) => {
    el.classList.remove('st-hover', 'st-active');
    el.classList.add(...states);
    return getComputedStyle(el);
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    restore = emulateStateCascade('.btn--filled-neutral');
  });

  afterEach(() => {
    restore();
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    delete document.documentElement.dataset['theme'];
  });

  const expectBackgrounds = (id: string, expected: string[]) =>
    STATES.forEach((st, i) => {
      const b = btn(id);
      const bg = set(b, st).backgroundColor;
      const ctx = `${id} ${st.join('+') || '平常'}`;
      expect(bg).withContext(`${ctx} 底`).toBe(expected[i]);
      for (const sel of id === 'desc' ? ['.btn__text', '.btn__desc', '.btn__shortcut'] : ['.btn__text']) {
        const part = b.querySelector(sel)!;
        expect(part).withContext(`${ctx} ${sel}`).toBeTruthy();
        const color = getComputedStyle(part).color;
        expect(color).withContext(`${ctx} ${sel}`).toBe(WHITE);
        expect(contrast(color, bg)).withContext(`${ctx} ${sel} 對比`).toBeGreaterThanOrEqual(4.5);
      }
    });

  it('淺色：平常 #686868、滑過 #535353、按下 #333333，文字、說明、快速鍵都是白字', () => {
    for (const id of ['plain', 'desc']) expectBackgrounds(id, ['rgb(104, 104, 104)', 'rgb(83, 83, 83)', 'rgb(51, 51, 51)', 'rgb(51, 51, 51)']);
  });

  it('深色：底色不變，文字、說明、快速鍵都是白字', () => {
    document.documentElement.dataset['theme'] = 'dark';
    for (const id of ['plain', 'desc']) expectBackgrounds(id, ['rgb(95, 104, 115)', 'rgb(108, 118, 131)', 'rgb(75, 84, 97)', 'rgb(75, 84, 97)']);
  });

  it('透明底的標籤跟著變白字，白底標籤不變；停用時標籤維持灰字', () => {
    const texts = (id: string) => Array.from(btn(id).querySelectorAll('app-label .label__text')).map((e) => getComputedStyle(e).color);
    for (const st of STATES) {
      set(btn('labels'), st);
      expect(texts('labels')).withContext(st.join('+') || '平常').toEqual([WHITE, WHITE, 'rgb(104, 104, 104)']);
    }
    expect(texts('labels-off')).toEqual(['rgb(104, 104, 104)']);
  });

  it('LightWhite 也變白字，編號反白：圓形白色、數字用按鈕當下的底色；白底標籤的編號不變', () => {
    const [light, white] = Array.from(btn('numbered').querySelectorAll('app-label'));
    const badge = (label: Element) => {
      const s = getComputedStyle(label.querySelector('.label__number-badge')!);
      return [s.backgroundColor, s.color];
    };
    for (const st of STATES) {
      const bg = set(btn('numbered'), st).backgroundColor;
      const at = st.join('+') || '平常';
      expect(getComputedStyle(light.querySelector('.label__text')!).color).withContext(at).toBe(WHITE);
      expect(badge(light)).withContext(at).toEqual([WHITE, bg]);
      expect(badge(white)).withContext(at).toEqual(['rgb(104, 104, 104)', WHITE]);
    }
  });

  it('停用、停用但可點、載入中：每種狀態的底色和字色都跟其他顏色的按鈕一樣', () => {
    for (const [id, ref] of [['off', 'primary-off'], ['soft-off', 'primary-off'], ['busy', 'primary-busy']]) {
      for (const st of STATES) {
        // 載入中沒有標題、說明可以比，比按鈕自己的字色
        const parts = id === 'busy' ? [] : ['.btn__text', '.btn__desc'];
        const look = (b: HTMLElement) => [set(b, st).backgroundColor, set(b, st).color, ...parts.map((s) => getComputedStyle(b.querySelector(s)!).color)];
        expect(look(btn(id))).withContext(`${id} ${st.join('+') || '平常'}`).toEqual(look(btn(ref)));
      }
    }
  });
});
