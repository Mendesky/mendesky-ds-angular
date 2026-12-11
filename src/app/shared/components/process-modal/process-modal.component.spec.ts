import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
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

/**
 * 減少動態：視窗開關都不播動畫——遮罩不淡入、不淡出，卡片關閉時不縮小、不往下移。
 * 做法照 modal-shell：開了減少動態，遮罩和卡片的進退場一律 animation: none。
 * 移除畫面的計時器不變（250ms），卡片停在原地 250ms 後直接不見；退場中的遮罩照樣點不到。
 * 量法同上一組：把條件剛好是 (prefers-reduced-motion: reduce) 的 @media 原地改成 all，讀算出來的樣式。
 */
describe('ProcessModalComponent — 開關動畫的減少動態', () => {
  let fixture: ComponentFixture<ProcessModalComponent>;
  const overlay = () => fixture.nativeElement.querySelector('.process-modal-overlay') as HTMLElement | null;
  const card = () => fixture.nativeElement.querySelector('.process-modal-card') as HTMLElement | null;
  const setOpen = (isOpen: boolean) => { fixture.componentRef.setInput('isOpen', isOpen); fixture.detectChanges(); };
  /** 先確認元素真的畫出來，才讀樣式：元素不在時測試不會空過 */
  const styleOf = (el: HTMLElement | null, name: string) => {
    expect(el).withContext(`${name} 要在畫面上`).not.toBeNull();
    return getComputedStyle(el!);
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(ProcessModalComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.componentRef.setInput('type', 'running');
    fixture.componentRef.setInput('message', '處理中');
    fixture.detectChanges();
  });
  afterEach(() => { fixture.nativeElement.remove(); fixture.destroy(); });

  it('平常：打開時遮罩淡入', () => {
    setOpen(true);
    expect(styleOf(overlay(), '遮罩').animationName).toContain('overlayFadeIn');
  });

  it('平常：關閉中遮罩淡出、卡片縮小下移', () => {
    setOpen(true);
    setOpen(false);
    expect(styleOf(overlay(), '遮罩').animationName).toContain('overlayFadeOut');
    expect(styleOf(card(), '卡片').animationName).toContain('processCardOut');
  });

  it('減少動態：打開時遮罩直接出現，不淡入', () => {
    setOpen(true);
    const restore = emulateReducedMotion();
    try {
      expect(styleOf(overlay(), '遮罩').animationName).toBe('none');
    } finally {
      restore();
    }
  });

  it('減少動態：關閉中遮罩不淡出，卡片不縮小、不往下移', () => {
    setOpen(true);
    setOpen(false);
    const restore = emulateReducedMotion();
    try {
      expect(styleOf(overlay(), '遮罩').animationName).withContext('遮罩').toBe('none');
      const st = styleOf(card(), '卡片');
      expect(st.animationName).withContext('卡片').toBe('none');
      expect(st.transform).withContext('卡片沒有縮放位移').toBe('none');
    } finally {
      restore();
    }
  });

  it('減少動態：關閉中的遮罩照樣點不到（不吃掉關閉後的第一下點擊）', () => {
    setOpen(true);
    setOpen(false);
    const restore = emulateReducedMotion();
    try {
      expect(styleOf(overlay(), '遮罩').pointerEvents).toBe('none');
    } finally {
      restore();
    }
  });

  /** 移除畫面靠元件程式的計時器，不讀樣式。所以這條除了改樣式表，還要讓 window.matchMedia 回報「減少動態」：
   *  元件若改成減少動態時縮短計時器（modal-shell 有 matchMedia 的寫法可抄），這條才會紅。 */
  it('減少動態：關閉 250ms 後畫面照樣拿掉', fakeAsync(() => {
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) => {
      if (q.includes('prefers-reduced-motion')) return { matches: q.includes('reduce'), media: q } as MediaQueryList;
      return real(q);
    });
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).withContext('matchMedia 回報減少動態').toBeTrue();
    const restore = emulateReducedMotion();
    try {
      setOpen(true);
      setOpen(false);
      expect(overlay()).withContext('關閉中還在').not.toBeNull();
      tick(249);
      fixture.detectChanges();
      expect(overlay()).withContext('249ms 還在').not.toBeNull();
      tick(1);
      fixture.detectChanges();
      expect(overlay()).withContext('250ms 拿掉').toBeNull();
    } finally {
      restore();
    }
  }));
});
