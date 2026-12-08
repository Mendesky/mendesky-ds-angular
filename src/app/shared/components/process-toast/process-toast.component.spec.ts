import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProcessToastComponent, ToastSize } from './process-toast.component';

/** DS-12：loading 的轉圈改用 app-spinner，大小跟成功、失敗圖示一樣（S 24、M 36），裝飾用（訊息已經念了） */
describe('ProcessToastComponent — loading 轉圈（DS-12）', () => {
  let fixture: ComponentFixture<ProcessToastComponent>;

  const render = (size: ToastSize) => {
    fixture = TestBed.createComponent(ProcessToastComponent);
    fixture.componentRef.setInput('type', 'loading');
    fixture.componentRef.setInput('message', '處理中…');
    fixture.componentRef.setInput('size', size);
    fixture.componentRef.setInput('stackMode', true);
    fixture.componentRef.setInput('duration', 999999);
    fixture.detectChanges();
  };

  afterEach(() => fixture.destroy());

  for (const [size, px] of [['S', '24'], ['M', '36']] as Array<[ToastSize, string]>) {
    it(`size=${size}：轉圈是 app-spinner、${px}px、裝飾用`, () => {
      render(size);
      const spinner = fixture.nativeElement.querySelector('[data-testid="process-toast-spinner"]') as HTMLElement;
      expect(spinner).not.toBeNull();
      expect(spinner.tagName).toBe('APP-SPINNER');
      expect(spinner.getAttribute('aria-hidden')).toBe('true');
      expect(spinner.querySelector('svg')!.getAttribute('width')).toBe(px);
    });
  }
});

/** 第 6 件組 2（2026-12-04、12-08 使用者拍板）：按鈕延伸到右緣、分隔線、底色改用新的綠紅 token、白底 toast 按鈕字 #535353。
 *  滑過、按下、鍵盤焦點和 768 上下的寬度、行數由 scripts/check-toast-action.mjs 在範例網站量（Karma 進不去這些狀態）。 */
describe('ProcessToastComponent — 帶按鈕的 toast', () => {
  let fixture: ComponentFixture<ProcessToastComponent>;
  const act = { label: '復原', onClick: () => {} };

  const render = (type: 'success' | 'error' | 'loading', size: ToastSize, withAction = true) => {
    fixture = TestBed.createComponent(ProcessToastComponent);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('message', '已移除項目');
    fixture.componentRef.setInput('size', size);
    fixture.componentRef.setInput('stackMode', true);
    fixture.componentRef.setInput('duration', 999999);
    if (withAction) fixture.componentRef.setInput('action', act);
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    const toast = fixture.nativeElement.querySelector('.toast') as HTMLElement;
    return { toast, btn: toast.querySelector('.toast__action') as HTMLElement | null };
  };

  afterEach(() => { fixture.nativeElement.remove(); fixture.destroy(); });

  it('有按鈕才加 toast--has-action（桌面加寬、三行只套在有按鈕的 toast）', () => {
    expect(render('success', 'S').toast.classList).toContain('toast--has-action');
    fixture.nativeElement.remove(); fixture.destroy();
    expect(render('success', 'S', false).toast.classList).not.toContain('toast--has-action');
  });

  for (const [type, bg] of [['success', 'rgb(83, 130, 39)'], ['error', 'rgb(201, 72, 72)']] as const) {
    it(`${type} 的底色是新的 token 值（白字 ≥ 4.5:1）`, () => {
      expect(getComputedStyle(render(type, 'S').toast).backgroundColor).toBe(bg);
    });
  }

  it('白底（loading）toast 的按鈕字是次要字色 #535353', () => {
    expect(getComputedStyle(render('loading', 'S').btn!).color).toBe('rgb(83, 83, 83)');
  });

  for (const size of ['S', 'M'] as ToastSize[]) {
    it(`size=${size}：按鈕上、下、右緣貼齊 toast，左邊一條 1px 分隔線`, () => {
      const { toast, btn } = render('success', size);
      const t = toast.getBoundingClientRect();
      const b = btn!.getBoundingClientRect();
      expect(Math.abs(b.top - t.top)).withContext('上緣').toBeLessThan(0.5);
      expect(Math.abs(b.bottom - t.bottom)).withContext('下緣').toBeLessThan(0.5);
      expect(Math.abs(b.right - t.right)).withContext('右緣').toBeLessThan(0.5);
      const cs = getComputedStyle(btn!);
      expect(cs.borderLeftWidth).toBe('1px');
      expect(cs.borderLeftStyle).toBe('solid');
      expect(cs.paddingLeft).withContext('按鈕左右內距：S 12px、M 16px').toBe(size === 'S' ? '12px' : '16px');
    });
  }
});
