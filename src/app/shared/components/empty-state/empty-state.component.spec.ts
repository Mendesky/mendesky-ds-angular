import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { EmptyStateComponent } from './empty-state.component';
import { By } from '@angular/platform-browser';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';

describe('EmptyStateComponent', () => {
  describe('message input', () => {
    let fixture: ComponentFixture<EmptyStateComponent>;
    let component: EmptyStateComponent;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [EmptyStateComponent],
      }).compileComponents();

      fixture = TestBed.createComponent(EmptyStateComponent);
      component = fixture.componentInstance;
    });

    it('給 message → 顯示文字', () => {
      component.message = '查無符合的項目';
      fixture.detectChanges();
      const p = fixture.debugElement.query(By.css('.es-message'));
      expect(p).toBeTruthy();
      expect(p.nativeElement.textContent).toContain('查無符合的項目');
    });

    it('message 為空字串 → 不顯示 .es-message', () => {
      component.message = '';
      fixture.detectChanges();
      const p = fixture.debugElement.query(By.css('.es-message'));
      expect(p).toBeNull();
    });

    it('無 message 無投影 → 仍渲染 illustration（.es-scene 存在）', () => {
      component.message = '';
      fixture.detectChanges();
      const scene = fixture.debugElement.query(By.css('.es-scene'));
      expect(scene).toBeTruthy();
    });
  });

  describe('illustration input（只有文字）', () => {
    let fixture: ComponentFixture<EmptyStateComponent>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [EmptyStateComponent],
      }).compileComponents();
      fixture = TestBed.createComponent(EmptyStateComponent);
    });

    const color = (el: Element) => getComputedStyle(el).color;

    it('illustration=false → 不渲染插圖，只留 message，文字用 --text/body（#686868）', () => {
      fixture.componentRef.setInput('illustration', false);
      fixture.componentRef.setInput('message', '沒有符合的項目');
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.es-scene'))).toBeNull();
      const p = fixture.debugElement.query(By.css('.es-message'));
      expect(p.nativeElement.textContent.trim()).toBe('沒有符合的項目');
      expect(color(p.nativeElement)).toBe('rgb(104, 104, 104)');
      expect(fixture.nativeElement.classList).toContain('es-host--text');
    });

    it('預設（不帶 illustration）→ 有插圖，文字用 --text/body（#686868，白底 5.57:1；原本 #939393 只有 3.07:1）', () => {
      fixture.componentRef.setInput('message', '目前無資料');
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.es-scene'))).toBeTruthy();
      expect(color(fixture.debugElement.query(By.css('.es-message')).nativeElement)).toBe('rgb(104, 104, 104)');
      expect(fixture.nativeElement.classList).not.toContain('es-host--text');
    });

    it('illustration=false 但 variant=error → 照常顯示錯誤版本，不套只有文字的樣式', () => {
      fixture.componentRef.setInput('illustration', false);
      fixture.componentRef.setInput('variant', 'error');
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.es-error-icon'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.es-title'))).toBeTruthy();
      expect(fixture.nativeElement.classList).not.toContain('es-host--text');
    });

    it('執行中 true→false→true 切換 → 插圖跟著消失又出現，host class 跟著拿掉', () => {
      fixture.componentRef.setInput('message', '沒有符合的項目');
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.es-scene'))).toBeTruthy();
      fixture.componentRef.setInput('illustration', false);
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.es-scene'))).toBeNull();
      expect(fixture.nativeElement.classList).toContain('es-host--text');
      fixture.componentRef.setInput('illustration', true);
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.es-scene'))).toBeTruthy();
      expect(fixture.nativeElement.classList).not.toContain('es-host--text');
    });

    it('illustration=false 且 message 為空字串 → 什麼都不渲染（沒有空白的文字段落）', () => {
      fixture.componentRef.setInput('illustration', false);
      fixture.componentRef.setInput('message', '');
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.css('.es-scene'))).toBeNull();
      expect(fixture.debugElement.query(By.css('.es-message'))).toBeNull();
    });
  });

  describe('illustration 靜態屬性與投影內容', () => {
    @Component({
      standalone: true,
      imports: [EmptyStateComponent],
      template: `<app-empty-state illustration="false" message="沒有符合的項目"><button class="projected-btn">重新整理</button></app-empty-state>`,
    })
    class StaticFalseHost {}

    it('靜態寫 illustration="false" → 當成 false：不畫插圖、套只有文字的樣式；投影內容照常顯示', async () => {
      await TestBed.configureTestingModule({ imports: [StaticFalseHost] }).compileComponents();
      const f = TestBed.createComponent(StaticFalseHost);
      f.detectChanges();
      const host: HTMLElement = f.nativeElement.querySelector('app-empty-state');
      expect(host.querySelector('.es-scene')).toBeNull();
      expect(host.classList).toContain('es-host--text');
      expect(host.querySelector('.es-message')?.textContent?.trim()).toBe('沒有符合的項目');
      expect(host.querySelector('.projected-btn')).toBeTruthy();
    });
  });

  describe('ng-content default slot', () => {
    @Component({
      standalone: true,
      imports: [EmptyStateComponent],
      template: `
        <app-empty-state message="">
          <span class="projected-child">投影按鈕</span>
        </app-empty-state>
      `,
    })
    class WrapperWithSlot {}

    let fixture: ComponentFixture<WrapperWithSlot>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [WrapperWithSlot],
      }).compileComponents();

      fixture = TestBed.createComponent(WrapperWithSlot);
      fixture.detectChanges();
    });

    it('給投影內容 → .projected-child 出現在 app-empty-state 內', () => {
      const child = fixture.debugElement.query(By.css('.projected-child'));
      expect(child).toBeTruthy();
      expect(child.nativeElement.textContent).toContain('投影按鈕');
    });
  });

  describe('variant="error"', () => {
    @Component({
      standalone: true,
      imports: [EmptyStateComponent],
      template: `
        <app-empty-state variant="error" title="附件清單載入失敗"
          description="請重試。如果一直失敗，請聯絡系統管理員。"
          message="不該出現的空狀態文字"
          [retrying]="retrying" (retry)="onRetry()">
          <span class="projected-child">自訂內容</span>
        </app-empty-state>
      `,
    })
    class ErrorHost {
      retrying = false;
      retryCount = 0;
      onRetry(): void { this.retryCount++; }
    }

    @Component({
      standalone: true,
      imports: [EmptyStateComponent],
      template: `<app-empty-state variant="error"></app-empty-state>`,
    })
    class ErrorNoRetryHost {}

    @Component({
      standalone: true,
      imports: [EmptyStateComponent],
      template: `<app-empty-state message="目前無資料" (retry)="onRetry()"></app-empty-state>`,
    })
    class EmptyWithRetryHost {
      onRetry(): void {}
    }

    let fixture: ComponentFixture<ErrorHost>;
    let host: ErrorHost;

    const retryButton = () => fixture.debugElement.query(By.css('.es-retry app-button'));
    const wrapper = () => fixture.debugElement.query(By.css('.es-wrapper')).nativeElement as HTMLElement;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ErrorHost, ErrorNoRetryHost, EmptyWithRetryHost],
      }).compileComponents();
      fixture = TestBed.createComponent(ErrorHost);
      host = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('不渲染插圖與 message；渲染 Alert-Info 圖示、標題、說明，外層 role="status"', () => {
      expect(fixture.debugElement.query(By.css('.es-scene'))).toBeNull();
      expect(fixture.debugElement.query(By.css('.es-message'))).toBeNull();
      const icon = fixture.debugElement.query(By.css('.es-error-icon'));
      expect(icon).toBeTruthy();
      expect((icon.componentInstance as IconComponent).name).toBe('Alert-Info');
      expect(icon.nativeElement.getAttribute('aria-hidden')).toBe('true');
      expect(fixture.debugElement.query(By.css('.es-title')).nativeElement.textContent.trim()).toBe('附件清單載入失敗');
      expect(fixture.debugElement.query(By.css('.es-description')).nativeElement.textContent.trim())
        .toBe('請重試。如果一直失敗，請聯絡系統管理員。');
      expect(wrapper().getAttribute('role')).toBe('status');
      // 外框不接焦點：重試中焦點留在重試鈕上，元件不必把焦點搬到外框
      expect(wrapper().hasAttribute('tabindex')).toBeFalse();
    });

    it('靜態寫 title="…" 時，host 不留原生 title 屬性（滑過不跳瀏覽器提示）', () => {
      const el = fixture.debugElement.query(By.css('app-empty-state')).nativeElement as HTMLElement;
      expect(el.hasAttribute('title')).toBeFalse();
    });

    it('自訂內容在錯誤版本也顯示', () => {
      expect(fixture.debugElement.query(By.css('.projected-child'))).toBeTruthy();
    });

    it('有接 retry → 出現重試鈕（外框、中性色、S、Refresh 圖示、文字「重試」）；按一下 emit 一次', () => {
      const btn = retryButton();
      expect(btn).toBeTruthy();
      const b = btn.componentInstance as ButtonComponent;
      expect(b.variant).toBe('outlined');
      expect(b.color).toBe('neutral');
      expect(b.size).toBe('S');
      expect(b.leftIcon).toBe('Refresh');
      expect(btn.nativeElement.textContent).toContain('重試');
      (btn.nativeElement.querySelector('button') as HTMLButtonElement).click();
      expect(host.retryCount).toBe(1);
    });

    it('沒接 retry → 沒有重試鈕；title 用預設「載入失敗」、沒有說明', () => {
      const f = TestBed.createComponent(ErrorNoRetryHost);
      f.detectChanges();
      expect(f.debugElement.query(By.css('.es-retry'))).toBeNull();
      expect(f.debugElement.query(By.css('.es-title')).nativeElement.textContent.trim()).toBe('載入失敗');
      expect(f.debugElement.query(By.css('.es-description'))).toBeNull();
    });

    it('retrying=true → 重試鈕是載入狀態、文字「重試中」；再觸發按鈕事件也不 emit', () => {
      host.retrying = true;
      fixture.detectChanges();
      const btn = retryButton();
      const b = btn.componentInstance as ButtonComponent;
      expect(b.loading).toBeTrue();
      expect(btn.nativeElement.textContent).toContain('重試中');
      // 直接觸發 app-button 的 btnClick，繞過按鈕自己的處理中判斷，驗元件自己的守門
      btn.triggerEventHandler('btnClick');
      expect(host.retryCount).toBe(0);
    });

    it('retrying 改回 false → 重試鈕恢復可按', () => {
      host.retrying = true;
      fixture.detectChanges();
      host.retrying = false;
      fixture.detectChanges();
      const btn = retryButton();
      expect((btn.componentInstance as ButtonComponent).loading).toBeFalse();
      (btn.nativeElement.querySelector('button') as HTMLButtonElement).click();
      expect(host.retryCount).toBe(1);
    });

    // 重試鈕處理中不再是原生停用（app-button 改用 aria-disabled），焦點本來就留在按鈕上，元件不必搬焦點。
    // 瀏覽器在下一次更新畫面時才把焦點從停用的元素移走，所以斷言前等兩幀。
    const waitFrames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

    it('焦點在重試鈕上時進入重試中 → 焦點留在重試鈕上', async () => {
      const nativeBtn = retryButton().nativeElement.querySelector('button') as HTMLButtonElement;
      nativeBtn.focus();
      expect(document.activeElement).toBe(nativeBtn);
      host.retrying = true;
      fixture.detectChanges();
      await waitFrames();
      expect(document.activeElement).toBe(retryButton().nativeElement.querySelector('button'));
      expect(document.activeElement).not.toBe(wrapper());
    });

    it('焦點不在重試鈕上時進入重試中 → 不搶焦點', async () => {
      const outside = document.createElement('button');
      document.body.appendChild(outside);
      outside.focus();
      host.retrying = true;
      fixture.detectChanges();
      await waitFrames();
      expect(document.activeElement).toBe(outside);
      outside.remove();
    });

    it('重試仍失敗（retrying 改回 false）→ 焦點還在重試鈕上，再按一次就能再試', async () => {
      const nativeBtn = retryButton().nativeElement.querySelector('button') as HTMLButtonElement;
      nativeBtn.focus();
      host.retrying = true;
      fixture.detectChanges();
      await waitFrames();
      host.retrying = false;
      fixture.detectChanges();
      await waitFrames();
      const btnAfter = retryButton().nativeElement.querySelector('button') as HTMLButtonElement;
      expect(document.activeElement).toBe(btnAfter);
      btnAfter.click();
      expect(host.retryCount).toBe(1);
    });

    it('預設版本（不帶 variant）即使接了 retry 也不出現重試鈕、沒有 role 與 tabindex', () => {
      const f = TestBed.createComponent(EmptyWithRetryHost);
      f.detectChanges();
      expect(f.debugElement.query(By.css('.es-scene'))).toBeTruthy();
      expect(f.debugElement.query(By.css('.es-message')).nativeElement.textContent).toContain('目前無資料');
      expect(f.debugElement.query(By.css('.es-retry'))).toBeNull();
      const w = f.debugElement.query(By.css('.es-wrapper')).nativeElement as HTMLElement;
      expect(w.getAttribute('role')).toBeNull();
      expect(w.getAttribute('tabindex')).toBeNull();
    });

    it('錯誤版本的 host 套 --es-min-height（使用端設 300px → host 高度至少 300px）', () => {
      const el = fixture.debugElement.query(By.css('app-empty-state')).nativeElement as HTMLElement;
      el.style.setProperty('--es-min-height', '300px');
      expect(el.getBoundingClientRect().height).toBeGreaterThanOrEqual(300);
    });
  });
});

/**
 * 減少動態：放大鏡不再一直擺動，停回原本畫的姿勢（不旋轉）。
 * 做法跟上傳區插圖一樣（upload-dropzone 的 .upload-illust-doc）：animation: none。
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

describe('EmptyStateComponent 減少動態', () => {
  let fixture: ComponentFixture<EmptyStateComponent>;
  const lens = () => fixture.nativeElement.querySelector('.es-search-group') as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [EmptyStateComponent] }).compileComponents();
    fixture = TestBed.createComponent(EmptyStateComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });
  afterEach(() => { fixture.nativeElement.remove(); fixture.destroy(); });

  it('平常：放大鏡一直左右擺動', () => {
    const st = getComputedStyle(lens());
    expect(st.animationName).toContain('es-scan');
    expect(st.animationIterationCount).toBe('infinite');
  });

  it('減少動態：放大鏡不擺動，停在原本畫的姿勢（不旋轉）', () => {
    const restore = emulateReducedMotion();
    try {
      const st = getComputedStyle(lens());
      expect(st.animationName).toBe('none');
      expect(st.transform).toBe('none');
    } finally {
      restore();
    }
    // 還原後回到平常：確認改的只有這一次
    expect(getComputedStyle(lens()).animationName).toContain('es-scan');
  });
});

/**
 * paused：使用端需要畫面靜止時（例如使用者正在旁邊的輸入框打字），讓放大鏡停在當下的位置。
 * 做法是 animation-play-state: paused，不拿掉動畫，改回 false 從原位接著擺。
 * 量的是瀏覽器算出來的樣式：paused 的規則寫在基底 .es-search-group 前面時，
 * 基底的 animation 簡寫會把 play-state 設回 running，畫面上看不出來，只有這裡量得到。
 */
@Component({
  standalone: true,
  imports: [EmptyStateComponent],
  template: `<app-empty-state paused message="目前無資料"></app-empty-state>`,
})
class StaticPausedHostComponent {}

describe('EmptyStateComponent paused input（放大鏡暫停）', () => {
  let fixture: ComponentFixture<EmptyStateComponent>;
  const lens = () => fixture.nativeElement.querySelector('.es-search-group') as HTMLElement | null;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [EmptyStateComponent, StaticPausedHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(EmptyStateComponent);
    // 要放進 document，getComputedStyle 才算得出元件樣式
    document.body.appendChild(fixture.nativeElement);
  });
  afterEach(() => { fixture.nativeElement.remove(); fixture.destroy(); });
  const nextFrames = (n: number) =>
    new Promise<void>((done) => { const step = (k: number): void => { if (k) requestAnimationFrame(() => step(k - 1)); else done(); }; step(n); });
  /** 放大鏡目前轉了幾度（瀏覽器算出來的 transform，含動畫當下的值） */
  const angleOf = (el: HTMLElement) => {
    const m = new DOMMatrix(getComputedStyle(el).transform);
    return (Math.atan2(m.b, m.a) * 180) / Math.PI;
  };

  it('沒傳 paused：放大鏡照常擺動，跟加這個屬性之前一樣', () => {
    fixture.detectChanges();
    const st = getComputedStyle(lens()!);
    expect(st.animationName).toMatch(/es-scan$/);
    expect(st.animationPlayState).toBe('running');
    expect(lens()!.classList).not.toContain('es-search-group--paused');
  });

  it('paused=true：停在當下的位置（play-state paused），動畫本身還在', () => {
    fixture.componentRef.setInput('paused', true);
    fixture.detectChanges();
    const st = getComputedStyle(lens()!);
    expect(st.animationPlayState).toBe('paused');
    expect(st.animationName).withContext('不是拿掉動畫，改回 false 才能從原位接著擺').toMatch(/es-scan$/);
  });

  it('paused 從 true 改回 false：恢復擺動', () => {
    fixture.componentRef.setInput('paused', true);
    fixture.detectChanges();
    fixture.componentRef.setInput('paused', false);
    fixture.detectChanges();
    expect(getComputedStyle(lens()!).animationPlayState).toBe('running');
  });

  // 上面幾條只量 play-state。這條量位置：樣板改成切換時重建節點（例如兩個分支各放一個放大鏡），
  // play-state 照樣對，畫面卻每次切換都跳回起點；平台每次開始、停止打字都會切換一次
  it('暫停停在當下的位置；改回 false 是同一個動畫從那裡接著擺，不跳回起點', async () => {
    fixture.detectChanges();
    const group = lens()!;
    const anim = group.getAnimations()[0] as CSSAnimation;
    expect(anim.animationName).toMatch(/es-scan$/);
    await anim.ready;
    await nextFrames(6);

    fixture.componentRef.setInput('paused', true);
    fixture.detectChanges();
    expect(lens()).withContext('同一個節點，沒有重建').toBe(group);
    expect(group.getAnimations()[0]).withContext('同一個動畫，沒有重新開始').toBe(anim);
    expect(anim.playState).toBe('paused');
    await anim.ready;
    const pausedAt = anim.currentTime as number;
    expect(pausedAt).withContext('暫停前真的擺過一段，才量得出有沒有跳回起點').toBeGreaterThan(0);
    const pausedAngle = angleOf(group);
    await nextFrames(3);
    expect(anim.currentTime).withContext('暫停時不往前走').toBe(pausedAt);
    expect(angleOf(group)).withContext('暫停時角度不變').toBeCloseTo(pausedAngle, 3);

    fixture.componentRef.setInput('paused', false);
    fixture.detectChanges();
    expect(lens()).withContext('同一個節點，沒有重建').toBe(group);
    expect(group.getAnimations()[0]).withContext('同一個動畫，沒有重新開始').toBe(anim);
    expect(anim.playState).toBe('running');
    await anim.ready;
    expect(anim.currentTime as number).withContext('從暫停的位置接著擺，不跳回起點').toBeGreaterThanOrEqual(pausedAt);
    await nextFrames(3);
    expect(anim.currentTime as number).withContext('恢復後真的在往前走').toBeGreaterThan(pausedAt);
  });

  it('一建立就 paused：停在原本畫的姿勢（不旋轉），跟減少動態時一樣，不是停在左邊最大傾斜', async () => {
    fixture.componentRef.setInput('paused', true);
    fixture.detectChanges();
    const anim = lens()!.getAnimations()[0] as CSSAnimation;
    await anim.ready;
    expect(anim.playState).toBe('paused');
    expect(Math.abs(angleOf(lens()!))).withContext(`目前 ${angleOf(lens()!).toFixed(2)} 度`).toBeLessThan(0.5);
  });

  it('樣板裡靜態寫 paused（沒有值）也算 true', () => {
    const host = TestBed.createComponent(StaticPausedHostComponent);
    document.body.appendChild(host.nativeElement);
    try {
      host.detectChanges();
      const group = host.nativeElement.querySelector('.es-search-group') as HTMLElement;
      expect(getComputedStyle(group).animationPlayState).toBe('paused');
    } finally {
      host.nativeElement.remove();
      host.destroy();
    }
  });

  it('paused=true 加上系統要求減少動態：不擺動，停回原本畫的姿勢（不旋轉）', () => {
    fixture.componentRef.setInput('paused', true);
    fixture.detectChanges();
    const restore = emulateReducedMotion();
    try {
      const st = getComputedStyle(lens()!);
      expect(st.animationName).toBe('none');
      expect(st.transform).toBe('none');
    } finally {
      restore();
    }
    expect(getComputedStyle(lens()!).animationName).toMatch(/es-scan$/);
  });

  it('錯誤版本、illustration=false 沒有放大鏡：paused=true 不影響畫面', () => {
    fixture.componentRef.setInput('paused', true);
    fixture.componentRef.setInput('variant', 'error');
    fixture.detectChanges();
    expect(lens()).toBeNull();
    expect(fixture.nativeElement.querySelector('.es-wrapper--error .es-title')).withContext('錯誤版本照常顯示').not.toBeNull();

    fixture.componentRef.setInput('variant', 'empty');
    fixture.componentRef.setInput('illustration', false);
    fixture.detectChanges();
    expect(lens()).toBeNull();
    expect(fixture.nativeElement.querySelector('.es-message')?.textContent?.trim()).toBe('目前無資料');
  });
});
