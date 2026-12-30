import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ICON_REGISTRY } from '@mendesky/ds';
import { ChannelIconComponent, ChannelIconSize, ChannelKind, ChannelState } from './channel-icon.component';

/** WCAG 相對亮度與對比 */
function contrast(a: number[], b: number[]): number {
  const lum = (c: number[]) => {
    const [r, g, bl] = c.map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

@Component({
  standalone: true,
  imports: [ChannelIconComponent],
  template: `<div class="row" style="display:flex;gap:4px;width:160px;font-size:14px;">
    <span>這是一個很長很長很長很長很長很長的名稱</span>
    <app-channel-icon channel="line" state="on" label="LINE：有"></app-channel-icon>
    <app-channel-icon channel="email" state="on" label="Email：有"></app-channel-icon>
  </div>`,
})
class NarrowRowComponent {}

@Component({
  standalone: true,
  imports: [ChannelIconComponent],
  template: `<div class="row" style="display:flex;width:80px;font-size:14px;line-height:20px;">
    <app-channel-icon channel="email" state="unset" label="Email：很長很長的說明文字，要換行" [showLabel]="true"></app-channel-icon>
  </div>`,
})
class NarrowLabelComponent {}

describe('ChannelIconComponent', () => {
  let fixture: ComponentFixture<ChannelIconComponent>;
  let host: HTMLElement;

  function render(channel: ChannelKind, state: ChannelState, extra: { size?: ChannelIconSize; showLabel?: boolean } = {}): void {
    fixture.componentRef.setInput('label', '管道文字');
    fixture.componentRef.setInput('channel', channel);
    fixture.componentRef.setInput('state', state);
    for (const [k, v] of Object.entries(extra)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
  }
  const tile = () => host.querySelector<HTMLElement>('.ds-channel-icon')!;
  const svg = () => host.querySelector('svg') as SVGSVGElement;
  const parse = (color: string) => color.match(/\d+/g)!.slice(0, 3).map(Number);
  const colors = () => ({ fg: parse(getComputedStyle(svg()).color), bg: parse(getComputedStyle(tile()).backgroundColor) });

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ChannelIconComponent] });
    fixture = TestBed.createComponent(ChannelIconComponent);
    host = fixture.nativeElement;
  });

  it('圖形來自本體的圖示登錄表，換管道就換圖形', () => {
    const d = (xml: string) => xml.match(/ d="([^"]+)"/)![1];
    render('line', 'on');
    expect(svg().querySelector('path')!.getAttribute('d')).toBe(d(ICON_REGISTRY['Line']));
    render('email', 'on');
    expect(svg().querySelector('path')!.getAttribute('d')).toBe(d(ICON_REGISTRY['Email']));
  });

  it('有是綠底白圖形；沒有和未設定是淺灰底中灰圖形', () => {
    render('line', 'on');
    expect(colors()).toEqual({ fg: [255, 255, 255], bg: [90, 140, 44] });
    for (const s of ['off', 'unset'] as const) {
      render('line', s);
      expect(colors()).withContext(s).toEqual({ fg: [125, 125, 125], bg: [231, 231, 231] });
    }
  });

  it('圖形對底色至少 3:1', () => {
    for (const s of ['on', 'off', 'unset'] as const) {
      render('email', s);
      const { fg, bg } = colors();
      expect(contrast(fg, bg)).withContext(s).toBeGreaterThanOrEqual(3);
    }
  });

  it('圖形在色塊正中間（誤差 0.5px 內）', () => {
    for (const c of ['line', 'email'] as const) {
      for (const size of ['16', '20', '48'] as const) {
        render(c, 'on', { size });
        const box = tile().getBoundingClientRect();
        const paths = Array.from(svg().querySelectorAll('path'), (p) => p.getBoundingClientRect());
        const cx = (Math.min(...paths.map((r) => r.left)) + Math.max(...paths.map((r) => r.right))) / 2;
        const cy = (Math.min(...paths.map((r) => r.top)) + Math.max(...paths.map((r) => r.bottom))) / 2;
        expect(Math.abs(cx - (box.left + box.right) / 2)).withContext(`${c} ${size} 水平`).toBeLessThanOrEqual(0.5);
        expect(Math.abs(cy - (box.top + box.bottom) / 2)).withContext(`${c} ${size} 垂直`).toBeLessThanOrEqual(0.5);
      }
    }
  });

  it('尺寸：預設 20，其他照 size', () => {
    render('line', 'on');
    expect(tile().getBoundingClientRect().width).toBe(20);
    for (const size of ['16', '20', '24', '32', '36', '48'] as const) {
      render('line', 'on', { size });
      const box = tile().getBoundingClientRect();
      expect([box.width, box.height]).toEqual([Number(size), Number(size)]);
    }
  });

  it('圖形的寬高是色塊的四分之三', () => {
    for (const size of ['16', '20', '24', '32', '36', '48'] as const) {
      render('line', 'on', { size });
      const box = svg().getBoundingClientRect();
      expect([box.width, box.height]).withContext(size).toEqual([Number(size) * 0.75, Number(size) * 0.75]);
    }
  });

  it('沒給 state 時是未設定（灰色）', () => {
    fixture.componentRef.setInput('label', '管道文字');
    fixture.componentRef.setInput('channel', 'line');
    fixture.detectChanges();
    expect(fixture.componentInstance.state).toBe('unset');
    expect(colors()).toEqual({ fg: [125, 125, 125], bg: [231, 231, 231] });
  });

  it('窄列：相鄰的色塊不重疊，也不超出列外', () => {
    const row = TestBed.createComponent(NarrowRowComponent);
    row.detectChanges();
    const box = row.nativeElement.querySelector('.row').getBoundingClientRect();
    const tiles = Array.from(row.nativeElement.querySelectorAll('.ds-channel-icon') as NodeListOf<HTMLElement>, (e) => e.getBoundingClientRect());
    expect(tiles.map((t) => t.width)).toEqual([20, 20]);
    expect(tiles[1].left).toBeGreaterThanOrEqual(tiles[0].right + 4);
    expect(tiles[1].right).toBeLessThanOrEqual(box.right);
  });

  it('窄的地方：顯示的文字換行，不超出容器', () => {
    const row = TestBed.createComponent(NarrowLabelComponent);
    row.detectChanges();
    const box = row.nativeElement.querySelector('.row').getBoundingClientRect();
    const label = row.nativeElement.querySelector('.ds-channel-icon__label').getBoundingClientRect();
    expect(label.right).toBeLessThanOrEqual(box.right);
    expect(label.height).toBeGreaterThan(30);
  });

  it('沒顯示文字時報讀軟體照念 label，畫面上不佔位置', () => {
    render('line', 'off');
    expect(tile().getAttribute('aria-hidden')).toBe('true');
    expect(host.textContent!.trim()).toBe('管道文字');
    expect(host.getBoundingClientRect().width).toBeLessThanOrEqual(24);
    const sr = host.querySelector<HTMLElement>('.ds-channel-icon__sr')!;
    expect(sr.closest('[aria-hidden="true"]')).toBeNull();
    expect(sr.checkVisibility({ checkVisibilityCSS: true } as CheckVisibilityOptions)).withContext('報讀軟體讀得到').toBeTrue();
  });

  it('showLabel：文字出現在色塊右邊，只有一份', () => {
    render('email', 'unset', { showLabel: true });
    expect(host.textContent!.trim()).toBe('管道文字');
    const label = host.querySelector('.ds-channel-icon__label')!.getBoundingClientRect();
    expect(label.width).toBeGreaterThan(20);
    expect(label.left).toBeGreaterThanOrEqual(tile().getBoundingClientRect().right);
  });

  it('不取得焦點', () => {
    render('line', 'on');
    expect(host.querySelector('button, a, [tabindex]')).toBeNull();
  });
});
