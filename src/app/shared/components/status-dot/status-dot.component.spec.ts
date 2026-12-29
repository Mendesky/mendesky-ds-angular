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
  const rgb = () => getComputedStyle(svg()).color.match(/\d+/g)!.slice(0, 3).map(Number);

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StatusDotComponent] });
    fixture = TestBed.createComponent(StatusDotComponent);
    host = fixture.nativeElement;
  });

  it('形狀不只靠顏色分辨：除了 warn 和 fail 相同，其他每種都不一樣', () => {
    const shapes = new Map<StatusKind, string>();
    for (const k of KINDS) {
      render(k);
      shapes.set(k, Array.from(svg().children).map((el) => el.outerHTML).join(''));
    }
    expect(shapes.get('warn')).toBe(shapes.get('fail'));
    expect(new Set(shapes.values()).size).toBe(5);
  });

  it('每種狀態對白底、對選取列底色 #eef9ff 都至少 3:1', () => {
    for (const k of KINDS) {
      render(k);
      expect(contrast(rgb(), [255, 255, 255])).withContext(`${k} 白底`).toBeGreaterThanOrEqual(3);
      expect(contrast(rgb(), [238, 249, 255])).withContext(`${k} 選取列`).toBeGreaterThanOrEqual(3);
    }
  });

  it('沒顯示文字時報讀軟體照念 label，畫面上不佔位置', () => {
    render('done');
    expect(svg().getAttribute('aria-hidden')).toBe('true');
    expect(host.textContent!.trim()).toBe('狀態文字');
    expect(host.getBoundingClientRect().width).toBeLessThanOrEqual(16);
  });

  it('showLabel：文字出現在點的右邊，只有一份', () => {
    render('done', { showLabel: true });
    expect(host.textContent!.trim()).toBe('狀態文字');
    const label = host.querySelector('.ds-status-dot__label')!.getBoundingClientRect();
    expect(label.width).toBeGreaterThan(20);
    expect(label.left).toBeGreaterThanOrEqual(svg().getBoundingClientRect().right);
  });

  it('尺寸 10、12、16', () => {
    for (const size of ['10', '12', '16'] as const) {
      render('empty', { size });
      expect(svg().getBoundingClientRect().width).toBe(Number(size));
      expect(svg().getBoundingClientRect().height).toBe(Number(size));
    }
  });

  it('不取得焦點', () => {
    render('fail');
    expect(host.querySelector('button, a, [tabindex]')).toBeNull();
    expect(host.hasAttribute('tabindex')).toBeFalse();
  });
});
