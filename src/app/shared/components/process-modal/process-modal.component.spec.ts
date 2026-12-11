import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProcessModalComponent } from './process-modal.component';

/** DS-12：running 的轉圈改用 app-spinner 36px（裝飾用）；訊息放在 role="status" 裡，報讀軟體念得到 */
describe('ProcessModalComponent — running 轉圈（DS-12）', () => {
  let fixture: ComponentFixture<ProcessModalComponent>;

  const open = (message: string) => {
    fixture = TestBed.createComponent(ProcessModalComponent);
    fixture.componentRef.setInput('type', 'running');
    fixture.componentRef.setInput('message', message);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
  };

  afterEach(() => fixture.destroy());

  it('轉圈是 app-spinner、36px、裝飾用', () => {
    open('帳號驗證中');
    const spinner = fixture.nativeElement.querySelector('app-spinner') as HTMLElement;
    expect(spinner).not.toBeNull();
    expect(spinner.getAttribute('aria-hidden')).toBe('true');
    expect(spinner.querySelector('svg')!.getAttribute('width')).toBe('36');
  });

  it('訊息在 role="status" 裡', () => {
    open('帳號驗證中');
    const status = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(status).not.toBeNull();
    expect(status.textContent?.trim()).toBe('帳號驗證中');
  });

  it('沒給訊息時念預設的「執行中請稍候」', () => {
    open('');
    const status = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(status.textContent?.trim()).toBe('執行中請稍候');
  });
});

/**
 * 第一輪審查：轉圈顏色固定是 --text/body #686868（跟訊息文字一樣），不跟著頁面的文字色走；
 * 報讀用的 role="status" 一直存在（視窗打開前就在），打開時才填訊息——區域跟視窗一起出現時，有些報讀軟體不會念。
 */
describe('ProcessModalComponent — 轉圈顏色與一直存在的 status', () => {
  let fixture: ComponentFixture<ProcessModalComponent>;
  const status = () => fixture.nativeElement.querySelector('[role="status"]') as HTMLElement | null;
  const setOpen = (isOpen: boolean) => { fixture.componentRef.setInput('isOpen', isOpen); fixture.detectChanges(); };

  beforeEach(() => {
    fixture = TestBed.createComponent(ProcessModalComponent);
    document.body.appendChild(fixture.nativeElement);
    // 頁面文字色故意跟 #686868 不同，才驗得出轉圈有沒有自己設顏色
    (fixture.nativeElement as HTMLElement).style.color = 'rgb(28, 28, 46)';
    fixture.componentRef.setInput('type', 'running');
    fixture.componentRef.setInput('message', '帳號驗證中');
    fixture.detectChanges();
  });

  afterEach(() => { fixture.nativeElement.remove(); fixture.destroy(); });

  it('轉圈是 #686868，不跟著頁面的文字色', () => {
    setOpen(true);
    const spinner = fixture.nativeElement.querySelector('app-spinner') as HTMLElement;
    expect(getComputedStyle(spinner).color).toBe('rgb(104, 104, 104)');
  });

  it('還沒打開：已經有一個空的 role="status"', () => {
    expect(status()).not.toBeNull();
    expect(status()!.textContent?.trim()).toBe('');
  });

  it('打開後：同一個 status 填入訊息；status 不在遮罩裡', () => {
    const before = status();
    setOpen(true);
    expect(status()).toBe(before);
    expect(status()!.textContent?.trim()).toBe('帳號驗證中');
    const overlay = fixture.nativeElement.querySelector('.process-modal-overlay') as HTMLElement;
    expect(overlay.contains(status())).toBeFalse();
  });

  it('畫面上的訊息不重複念（報讀只念 status 那一份）', () => {
    setOpen(true);
    const visible = fixture.nativeElement.querySelector('.process-modal__text') as HTMLElement;
    expect(visible.textContent?.trim()).toBe('帳號驗證中');
    expect(visible.getAttribute('aria-hidden')).toBe('true');
  });

  it('關掉後：status 清空', () => {
    setOpen(true);
    setOpen(false);
    expect(status()!.textContent?.trim()).toBe('');
  });

  it('congratulation：status 不填（只有處理中才念）', () => {
    fixture.componentRef.setInput('type', 'congratulation');
    setOpen(true);
    expect(status()!.textContent?.trim()).toBe('');
  });
});

/**
 * 減少動態：恭喜版的彩帶不再一直晃，停回原本畫的樣子（各自的角度）。
 * 做法跟上傳區插圖一樣：animation: none。
 * Karma 開不了「減少動態」，所以把樣式表裡條件剛好是 (prefers-reduced-motion: reduce) 的 @media 區塊，
 * 在原本的位置改成 all（規則的前後順序、選擇器都不動），再讀瀏覽器算出來的樣式。
 * 這樣 @media 區塊被移到基底規則前面、或基底規則的選擇器變得更具體時，算出來的樣式會照樣在動，測試會紅。
 * 條件要完全等於 (prefers-reduced-motion: reduce)：加了 and (min-width: 9999px) 這類永遠不成立的條件，不算。
 */
function emulateReducedMotion(): () => void {
  const changed: { media: MediaList; was: string }[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSMediaRule)) continue;
      const text = rule.media.mediaText.replace(/\s+/g, ' ').trim();
      if (text !== '(prefers-reduced-motion: reduce)') continue;
      changed.push({ media: rule.media, was: rule.media.mediaText });
      rule.media.mediaText = 'all';
    }
  }
  return () => changed.forEach(({ media, was }) => (media.mediaText = was));
}

describe('ProcessModalComponent — 恭喜版彩帶的減少動態', () => {
  let fixture: ComponentFixture<ProcessModalComponent>;
  const confetti = () => Array.from(fixture.nativeElement.querySelectorAll('.confetti')) as HTMLElement[];

  beforeEach(() => {
    fixture = TestBed.createComponent(ProcessModalComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.componentRef.setInput('type', 'congratulation');
    fixture.componentRef.setInput('message', '完成');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
  });
  afterEach(() => { fixture.nativeElement.remove(); fixture.destroy(); });

  it('平常：8 片彩帶都一直晃', () => {
    expect(confetti().length).toBe(8);
    for (const c of confetti()) {
      const st = getComputedStyle(c);
      expect(st.animationName).toContain('confetti-fall');
      expect(st.animationIterationCount).toBe('infinite');
    }
  });

  it('減少動態：8 片彩帶都不晃，停在原本畫的角度，不透明度是原本的 0.9', () => {
    expect(confetti().length).toBe(8);
    // 原本畫的樣子：只在這一片上暫時拿掉動畫來讀
    const pose = confetti().map(c => { c.style.animation = 'none'; const st = getComputedStyle(c); const v = [st.transform, st.opacity].join('|'); c.style.animation = ''; return v; });
    const restore = emulateReducedMotion();
    try {
      confetti().forEach((c, i) => {
        const st = getComputedStyle(c);
        expect(st.animationName).withContext(`第 ${i + 1} 片`).toBe('none');
        expect([st.transform, st.opacity].join('|')).withContext(`第 ${i + 1} 片`).toBe(pose[i]);
        expect(st.opacity).withContext(`第 ${i + 1} 片`).toBe('0.9');
      });
    } finally {
      restore();
    }
    expect(getComputedStyle(confetti()[0]).animationName).toContain('confetti-fall');
  });
});
