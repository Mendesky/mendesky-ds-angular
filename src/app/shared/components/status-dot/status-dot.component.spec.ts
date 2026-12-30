import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StatusDotComponent, StatusDotSize, StatusKind } from './status-dot.component';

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
  imports: [StatusDotComponent],
  template: `<div class="row" style="display:flex;gap:4px;width:160px;font-size:14px;">
    <span>這是一個很長很長很長很長很長很長的名稱</span>
    <app-status-dot status="done" size="24" label="完成"></app-status-dot>
    <app-status-dot status="warn" size="24" label="需注意"></app-status-dot>
  </div>`,
})
class NarrowRowComponent {}

@Component({
  standalone: true,
  imports: [StatusDotComponent],
  template: `<div class="row" style="display:flex;width:80px;font-size:14px;line-height:20px;">
    <app-status-dot status="done" label="很長很長的說明文字，一行放不下" [showLabel]="true"></app-status-dot>
  </div>`,
})
class NarrowLabelComponent {}

@Component({
  standalone: true,
  imports: [StatusDotComponent],
  template: `<div class="row" style="display:flex;width:80px;font-size:14px;line-height:20px;">
    <app-status-dot status="done" label="Internationalisierungsbeauftragte" [showLabel]="true"></app-status-dot>
  </div>`,
})
class LongWordComponent {}

describe('StatusDotComponent', () => {
  let fixture: ComponentFixture<StatusDotComponent>;
  let host: HTMLElement;
  const KINDS: StatusKind[] = ['done', 'part', 'empty', 'warn', 'fail', 'na'];

  function render(status: StatusKind, extra: { size?: StatusDotSize; showLabel?: boolean } = {}): void {
    fixture.componentRef.setInput('label', '狀態文字');
    fixture.componentRef.setInput('status', status);
    for (const [k, v] of Object.entries(extra)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
  }
  const svg = () => host.querySelector('svg') as SVGSVGElement;
  const parse = (color: string) => color.match(/\d+/g)!.slice(0, 3).map(Number);
  /** 實際畫出來的顏色：實心的取 fill、線條取 stroke（不含裡面的勾、✕、驚嘆號，也不含三角形的黃底） */
  const drawn = () => [
    ...Array.from(svg().querySelectorAll('.ds-status-dot__fill'), (el) => parse(getComputedStyle(el).fill)),
    ...Array.from(svg().querySelectorAll('.ds-status-dot__line'), (el) => parse(getComputedStyle(el).stroke)),
  ];
  const caution = () => parse(getComputedStyle(svg().querySelector('.ds-status-dot__caution')!).fill);

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StatusDotComponent] });
    fixture = TestBed.createComponent(StatusDotComponent);
    host = fixture.nativeElement;
  });

  it('形狀不只靠顏色分辨：六種都不一樣', () => {
    const shapes = new Map<StatusKind, string>();
    for (const k of KINDS) {
      render(k);
      shapes.set(k, Array.from(svg().children).map((el) => el.outerHTML).join(''));
    }
    expect(new Set(shapes.values()).size).toBe(6);
  });

  it('每種狀態畫的是自己的形狀和顏色', () => {
    const parts = (k: StatusKind) => {
      render(k);
      return Array.from(svg().children, (el) => `${el.tagName}.${el.getAttribute('class')!.replace(/ds-status-dot__/g, '')}`).join(' ');
    };
    const mark = () => svg().querySelector('.ds-status-dot__mark')!.getAttribute('d')!;
    expect(parts('done')).toBe('circle.fill path.mark');
    expect(mark()).withContext('勾').toMatch(/^M4\.6 8\.2/);
    expect(drawn()[0]).withContext('綠').toEqual([90, 140, 44]);
    expect(parts('part')).toBe('circle.line path.fill');
    expect(drawn()[0]).withContext('藍').toEqual([40, 126, 169]);
    expect(parts('empty')).toBe('circle.line');
    expect(svg().querySelector('circle')!.getAttribute('stroke-dasharray')).withContext('虛線').toMatch(/^[\d.]+ [\d.]+$/);
    render('part');
    expect(svg().querySelector('circle')!.hasAttribute('stroke-dasharray')).withContext('半圓的外圈是實線').toBeFalse();
    expect(parts('na')).toBe('path.line');
    expect(parts('warn')).toBe('path.caution line');
    expect(drawn()[0]).withContext('外框').toEqual([146, 117, 60]);
    expect(caution()).withContext('黃').toEqual([255, 194, 26]);
    expect(parts('fail')).toBe('circle.fill path.mark');
    expect(drawn()[0]).withContext('紅').toEqual([165, 59, 59]);
    expect(mark()).withContext('✕').toMatch(/^M5\.4 5\.4/);
  });

  it('需注意的驚嘆號 24 以上才畫，在黃底上看得清楚', () => {
    for (const size of ['12', '16'] as const) {
      render('warn', { size });
      expect(svg().querySelector('.ds-status-dot__mark')).withContext(size).toBeNull();
    }
    for (const size of ['24', '32', '36', '48'] as const) {
      render('warn', { size });
      const mark = svg().querySelector('.ds-status-dot__mark')!;
      expect(mark.getAttribute('d')).withContext(size).toMatch(/^M8 6/);
      expect(contrast(parse(getComputedStyle(mark).stroke), caution())).withContext(size).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('不認得的值畫成未完成，不會變成需注意或失敗', () => {
    render('empty');
    const empty = svg().innerHTML;
    const color = drawn();
    render(undefined as unknown as StatusKind);
    expect(svg().innerHTML).toBe(empty);
    expect(drawn()).withContext('顏色也跟未完成一樣').toEqual(color);
  });

  it('每種狀態對白底、對選取列底色 #eef9ff 都至少 3:1', () => {
    for (const k of KINDS) {
      render(k);
      expect(drawn().length).withContext(k).toBeGreaterThan(0);
      for (const c of drawn()) {
        expect(contrast(c, [255, 255, 255])).withContext(`${k} 白底`).toBeGreaterThanOrEqual(3);
        expect(contrast(c, [238, 249, 255])).withContext(`${k} 選取列`).toBeGreaterThanOrEqual(3);
      }
      const mark = svg().querySelector('.ds-status-dot__mark');
      if (mark) expect(contrast(parse(getComputedStyle(mark).stroke), drawn()[0])).withContext(`${k} 圓裡的圖形`).toBeGreaterThanOrEqual(3);
    }
  });

  it('沒顯示文字時報讀軟體照念 label，畫面上不佔位置', () => {
    render('done');
    expect(svg().getAttribute('aria-hidden')).toBe('true');
    expect(host.textContent!.trim()).toBe('狀態文字');
    expect(host.getBoundingClientRect().width).toBeLessThanOrEqual(16);
    const sr = host.querySelector<HTMLElement>('.ds-status-dot__sr')!;
    expect(sr.closest('[aria-hidden="true"]')).toBeNull();
    expect(sr.checkVisibility({ checkVisibilityCSS: true } as CheckVisibilityOptions)).withContext('報讀軟體讀得到').toBeTrue();
  });

  it('showLabel：文字出現在點的右邊，只有一份', () => {
    render('done', { showLabel: true });
    expect(host.textContent!.trim()).toBe('狀態文字');
    const label = host.querySelector('.ds-status-dot__label')!.getBoundingClientRect();
    expect(label.width).toBeGreaterThan(20);
    expect(label.left).toBeGreaterThanOrEqual(svg().getBoundingClientRect().right);
  });

  it('尺寸跟圖示一樣：12、16、24、32、36、48', () => {
    for (const size of ['12', '16', '24', '32', '36', '48'] as const) {
      render('empty', { size });
      expect(svg().getBoundingClientRect().width).toBe(Number(size));
      expect(svg().getBoundingClientRect().height).toBe(Number(size));
    }
  });

  it('24 以上線條跟圖示一樣粗（24px 時 2px）', () => {
    for (const size of ['24', '48'] as const) {
      render('empty', { size });
      const drawnWidth = Number(svg().querySelector('circle')!.getAttribute('stroke-width')) * (Number(size) / 16);
      expect(drawnWidth).withContext(size).toBeCloseTo(Number(size) / 12, 5);
      render('warn', { size });
      const outline = Number(svg().querySelector('.ds-status-dot__line')!.getAttribute('stroke-width')) * (Number(size) / 16);
      expect(outline).withContext(`三角形外框 ${size}`).toBeCloseTo(Number(size) / 12, 5);
    }
  });

  it('窄列：相鄰的點不重疊，也不超出列外', () => {
    const row = TestBed.createComponent(NarrowRowComponent);
    row.detectChanges();
    const box = row.nativeElement.querySelector('.row').getBoundingClientRect();
    const dots = Array.from(row.nativeElement.querySelectorAll('svg') as NodeListOf<SVGSVGElement>, (e) => e.getBoundingClientRect());
    expect(dots.map((d) => d.width)).toEqual([24, 24]);
    expect(dots[1].left).toBeGreaterThanOrEqual(dots[0].right + 4);
    expect(dots[1].right).toBeLessThanOrEqual(box.right);
  });

  it('窄的地方：顯示的文字換行，不超出容器', () => {
    const row = TestBed.createComponent(NarrowLabelComponent);
    row.detectChanges();
    const box = row.nativeElement.querySelector('.row').getBoundingClientRect();
    const label = row.nativeElement.querySelector('.ds-status-dot__label').getBoundingClientRect();
    expect(label.right).toBeLessThanOrEqual(box.right);
    expect(label.height).toBeGreaterThan(30);
  });

  it('窄的地方：長的英文字會斷開，不超出容器', () => {
    const row = TestBed.createComponent(LongWordComponent);
    row.detectChanges();
    const range = document.createRange();
    range.selectNodeContents(row.nativeElement.querySelector('.ds-status-dot__label'));
    const box = row.nativeElement.querySelector('.row').getBoundingClientRect();
    const right = Math.max(...Array.from(range.getClientRects(), (r) => r.right));
    expect(right).toBeLessThanOrEqual(box.right + 0.5);
  });

  it('不取得焦點', () => {
    render('fail');
    expect(host.querySelector('button, a, [tabindex]')).toBeNull();
    expect(host.hasAttribute('tabindex')).toBeFalse();
  });
});
