import { Component } from '@angular/core';
import { ComponentFixture, ComponentFixtureAutoDetect, TestBed } from '@angular/core/testing';
import { ButtonComponent } from './button.component';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';

/**
 * 處理中（loading）時焦點留在按鈕上（2026-12-11）。
 * 原本處理中把內層 button 設成原生 disabled，焦點在按鈕上時瀏覽器會把焦點丟到 body；
 * 送出失敗後按 Tab 從頁面最上面開始。改成 aria-disabled＋aria-busy，焦點留著，點擊、Enter、Space 都不觸發。
 *
 * 用 ComponentFixtureAutoDetect：使用端在 btnClick 裡把 loading 設成 true，跟真的 App 一樣在同一次事件後就更新畫面
 * （Pattern 44：處理器改狀態、外層在同一次事件裡判斷時，測試要每次事件後都更新）。
 * 處理中停在 true 由測試自己控制（release()），在結束前斷言中間狀態。
 *
 * 焦點：Chrome 在下一次更新畫面時才把焦點從停用的按鈕移走，所以斷言焦點前要等兩幀（waitFrames）；沒等的話改之前也是綠的。
 * 範例網站上另由 scripts/check-button-loading.mjs 用真的鍵盤、滑鼠再量一次。
 */
@Component({
  standalone: true,
  imports: [ButtonComponent],
  template: `
    <input class="other" aria-label="其他欄位">
    <app-button class="ctl" text="完成" loadingText="處理中…" [loading]="loading" [disabled]="disabled"
      [clickableWhenDisabled]="clickableWhenDisabled" [disabledMessage]="'還不能送出'"
      (btnClick)="onSubmit()" (disabledClick)="disabledClicks = disabledClicks + 1"
      (click)="hostClicks = hostClicks + 1"></app-button>
    <button class="next" type="button">下一個</button>
  `,
})
class SubmitHostComponent {
  loading = false;
  disabled = false;
  clickableWhenDisabled = false;
  submits = 0;
  hostClicks = 0;
  disabledClicks = 0;
  release: () => void = () => undefined;

  onSubmit(): void {
    this.submits++;
    this.loading = true;
    new Promise<void>((resolve) => (this.release = resolve)).then(() => (this.loading = false));
  }
}

@Component({
  standalone: true,
  imports: [ButtonComponent, ModalShellComponent],
  template: `
    <app-modal-shell [isOpen]="true" ariaLabel="確認視窗">
      <app-button class="ctl" text="確認" [loading]="loading" (btnClick)="loading = true"></app-button>
    </app-modal-shell>
  `,
})
class ModalHostComponent {
  loading = false;
}

const flush = () => new Promise<void>((r) => setTimeout(r));
/** 等瀏覽器更新兩次畫面：焦點被移走發生在這時候 */
const waitFrames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

describe('ButtonComponent — 處理中焦點留在按鈕上', () => {
  let fixture: ComponentFixture<SubmitHostComponent>;
  let host: SubmitHostComponent;
  const el = () => fixture.nativeElement as HTMLElement;
  const btn = () => el().querySelector('.ctl button.btn') as HTMLButtonElement;
  const spinner = () => el().querySelector('.ctl .btn__spinner');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SubmitHostComponent, ModalHostComponent],
      providers: [{ provide: ComponentFixtureAutoDetect, useValue: true }],
    }).compileComponents();
    fixture = TestBed.createComponent(SubmitHostComponent);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
  });

  afterEach(() => {
    host.release();
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
  });

  /** 聚焦按鈕、按下（Enter、Space、滑鼠點最後都是內層 button 的 click），使用端在 btnClick 裡進入處理中 */
  async function submitFromButton(): Promise<void> {
    btn().focus();
    expect(document.activeElement).withContext('按下前焦點在按鈕').toBe(btn());
    btn().click();
    await flush();
    await waitFrames();
    expect(spinner()).withContext('處理中真的出現了').not.toBeNull();
  }

  it('焦點在按鈕上進入處理中：焦點留在按鈕上，不掉到 body', async () => {
    await submitFromButton();
    expect(document.activeElement).toBe(btn());
  });

  it('處理中：內層 button 沒有原生 disabled，有 aria-disabled="true"、aria-busy="true"', async () => {
    await submitFromButton();
    expect(btn().hasAttribute('disabled')).toBe(false);
    expect(btn().getAttribute('aria-disabled')).toBe('true');
    expect(btn().getAttribute('aria-busy')).toBe('true');
  });

  it('處理中再按：不送 btnClick，也不冒泡到使用端寫在 app-button 上的 (click)', async () => {
    await submitFromButton();
    const hostBefore = host.hostClicks;
    btn().click();
    btn().click();
    await flush();
    expect(host.submits).toBe(1);
    expect(host.hostClicks).toBe(hostBefore);
  });

  it('處理中用滑鼠點：點到的是內層 button（不是穿過去落在外層 app-button）', async () => {
    await submitFromButton();
    const r = btn().getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    expect(hit && btn().contains(hit)).withContext(`點到 ${hit?.tagName}.${(hit as HTMLElement)?.className}`).toBe(true);
  });

  it('處理中結束：焦點還在按鈕上，屬性拿掉，再按一次送出', async () => {
    await submitFromButton();
    host.release();
    await flush();
    await fixture.whenStable();
    expect(spinner()).toBeNull();
    expect(document.activeElement).toBe(btn());
    expect(btn().hasAttribute('aria-disabled')).toBe(false);
    expect(btn().hasAttribute('aria-busy')).toBe(false);
    btn().click();
    await flush();
    expect(host.submits).toBe(2);
  });

  const key = (type: 'keydown' | 'keyup', k: string, repeat = false) => {
    const e = new KeyboardEvent(type, { key: k, repeat, bubbles: true, cancelable: true });
    btn().dispatchEvent(e);
    return e;
  };

  it('處理中按 Enter、Space：擋下（不觸發點擊），也不往外層傳', async () => {
    await submitFromButton();
    let outer = 0;
    const onOuter = () => outer++;
    (fixture.nativeElement as HTMLElement).addEventListener('keydown', onOuter);
    for (const k of ['Enter', ' ']) {
      const e = key('keydown', k);
      expect(e.defaultPrevented).withContext(`${k} 擋下`).toBeTrue();
      key('keyup', k);
    }
    expect(outer).withContext('外層收不到').toBe(0);
    const other = key('keydown', 'Tab');
    expect(other.defaultPrevented).withContext('其他鍵照常').toBeFalse();
    expect(outer).toBe(1);
    (fixture.nativeElement as HTMLElement).removeEventListener('keydown', onOuter);
  });

  it('處理中按下、處理結束時還按著：Enter 連發、Space 放開都擋下；放開後恢復', async () => {
    await submitFromButton();
    key('keydown', 'Enter');
    key('keydown', ' ');
    host.release();
    await flush();
    await fixture.whenStable();
    expect(spinner()).toBeNull();
    expect(key('keydown', 'Enter', true).defaultPrevented).withContext('Enter 連發').toBeTrue();
    expect(key('keyup', 'Enter').defaultPrevented).withContext('Enter 放開').toBeTrue();
    expect(key('keydown', ' ', true).defaultPrevented).withContext('Space 連發').toBeTrue();
    expect(key('keyup', ' ').defaultPrevented).withContext('Space 放開不觸發點擊').toBeTrue();
    expect(key('keydown', 'Enter').defaultPrevented).withContext('放開後再按 Enter 照常').toBeFalse();
    expect(key('keydown', ' ').defaultPrevented).withContext('放開後再按 Space 照常').toBeFalse();
    expect(key('keyup', ' ').defaultPrevented).toBeFalse();
  });

  it('處理中按住 Space、焦點離開後在別處放開：回來第一次按 Space 照常（不會被當成處理中那一次擋掉）', async () => {
    await submitFromButton();
    key('keydown', ' ');
    // 按著時 Tab 走開：keyup 落在別的元素上，這顆收不到。
    // CI 視窗沒焦點時 focus() 不發 blur（見記憶 focus_tests_timing），這裡直接送 blur 事件
    btn().dispatchEvent(new FocusEvent('blur'));
    host.release();
    await flush();
    await fixture.whenStable();
    expect(spinner()).toBeNull();
    expect(key('keydown', ' ').defaultPrevented).withContext('回來按 Space').toBeFalse();
    expect(key('keyup', ' ').defaultPrevented).withContext('放開照常觸發點擊').toBeFalse();
  });

  it('不是處理中：Enter 連發照常（只擋處理中按下的那一次）', async () => {
    btn().focus();
    expect(key('keydown', 'Enter').defaultPrevented).toBeFalse();
    expect(key('keydown', 'Enter', true).defaultPrevented).toBeFalse();
    key('keyup', 'Enter');
  });

  it('焦點不在按鈕上時進入處理中：焦點不動', async () => {
    const other = el().querySelector('.other') as HTMLInputElement;
    other.focus();
    host.loading = true;
    fixture.detectChanges();
    await flush();
    expect(spinner()).not.toBeNull();
    expect(document.activeElement).toBe(other);
  });

  it('disabled＋loading：以 disabled 為準，內層 button 是原生停用', async () => {
    host.disabled = true;
    host.loading = true;
    fixture.detectChanges();
    await flush();
    expect(btn().hasAttribute('disabled')).toBe(true);
  });

  it('clickableWhenDisabled＋disabled＋loading：以 disabled 為準，原生停用（跟改之前一樣），點了什麼都不送', async () => {
    host.clickableWhenDisabled = true;
    host.disabled = true;
    host.loading = true;
    fixture.detectChanges();
    await flush();
    expect(btn().disabled).withContext('原生停用，Tab 不會停').toBe(true);
    expect(btn().hasAttribute('aria-busy')).withContext('不是處理中（以 disabled 為準）').toBe(false);
    expect(btn().getAttribute('aria-disabled')).toBe('true');
    expect(getComputedStyle(btn()).pointerEvents).withContext('跟原生停用一樣接不到滑鼠').toBe('none');
    btn().click();
    await flush();
    expect(host.disabledClicks).toBe(0);
    expect(host.submits).toBe(0);
  });

  it('clickableWhenDisabled＋disabled（沒處理中）：照舊可以點，送 disabledClick，不送 btnClick', async () => {
    host.clickableWhenDisabled = true;
    host.disabled = true;
    fixture.detectChanges();
    await flush();
    expect(btn().hasAttribute('disabled')).toBe(false);
    expect(btn().getAttribute('aria-disabled')).toBe('true');
    expect(btn().hasAttribute('aria-busy')).toBe(false);
    btn().click();
    await flush();
    expect(host.disabledClicks).toBe(1);
    expect(host.submits).toBe(0);
  });

  it('disabled（沒處理中）：照舊是原生停用', async () => {
    host.disabled = true;
    fixture.detectChanges();
    await flush();
    expect(btn().hasAttribute('disabled')).toBe(true);
    expect(btn().hasAttribute('aria-busy')).toBe(false);
  });

  it('包在 app-modal-shell 裡：處理中焦點留在視窗裡的按鈕上', async () => {
    const mf = TestBed.createComponent(ModalHostComponent);
    await mf.whenStable();
    await flush();
    const mb = document.querySelector('[role="dialog"] app-button.ctl button.btn') as HTMLButtonElement
      ?? (mf.nativeElement as HTMLElement).querySelector('app-button.ctl button.btn') as HTMLButtonElement;
    expect(mb).withContext('視窗裡找得到按鈕').not.toBeNull();
    mb.focus();
    mb.click();
    await flush();
    await waitFrames();
    expect(mf.componentInstance.loading).toBe(true);
    expect(document.activeElement).toBe(mb);
    mf.destroy();
  });
});

/**
 * loadingLabel（2026-12-11，跟 app-icon-btn 同一套，Pattern 43）：
 * 設了就在按鈕外面放一個一直存在、看不見的 role="status"，處理中才填字、結束清空。
 * 區域要在處理中之前就存在，報讀軟體才會念「新出現的字」；放在按鈕裡只會被當成按鈕名稱。
 * 沒設：沒有 status（只有 aria-busy、aria-disabled），跟 icon-btn 一樣。
 */
@Component({
  standalone: true,
  imports: [ButtonComponent],
  template: `<app-button class="ctl" text="完成" [loading]="loading" [disabled]="disabled" [loadingLabel]="loadingLabel"></app-button>`,
})
class LoadingLabelHostComponent {
  loading = false;
  disabled = false;
  loadingLabel = '送出中';
}

describe('ButtonComponent — loadingLabel 報讀', () => {
  let fixture: ComponentFixture<LoadingLabelHostComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const status = () => el().querySelector('.ctl [role="status"]') as HTMLElement | null;
  const set = (patch: Partial<LoadingLabelHostComponent>) => {
    Object.assign(fixture.componentInstance, patch);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LoadingLabelHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(LoadingLabelHostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('沒設 loadingLabel：沒有 role="status"', () => {
    set({ loadingLabel: '' });
    expect(status()).toBeNull();
    set({ loading: true });
    expect(status()).toBeNull();
  });

  it('設了、還沒處理中：已經有一個空的 role="status"，在內層 button 外面', () => {
    const s = status();
    expect(s).not.toBeNull();
    expect(s!.textContent!.trim()).toBe('');
    expect(s!.closest('button')).toBeNull();
  });

  it('處理中：同一個 status 填入 loadingLabel；結束後清空', () => {
    const before = status();
    set({ loading: true });
    expect(status()).withContext('處理中還是同一個元素（沒有重建）').toBe(before);
    expect(status()!.textContent!.trim()).toBe('送出中');
    set({ loading: false });
    expect(status()).toBe(before);
    expect(status()!.textContent!.trim()).toBe('');
  });

  it('disabled＋loading：status 是空的（以 disabled 為準）', () => {
    set({ disabled: true, loading: true });
    expect(status()).not.toBeNull();
    expect(status()!.textContent!.trim()).toBe('');
  });

  it('status 視覺上隱藏、不佔版面；也不算進按鈕名稱', () => {
    set({ loading: true });
    const r = status()!.getBoundingClientRect();
    expect(r.width).toBeLessThanOrEqual(1);
    expect(r.height).toBeLessThanOrEqual(1);
    const btn = el().querySelector('.ctl button.btn') as HTMLButtonElement;
    expect(btn.textContent).not.toContain('送出中');
  });
});


/** Pattern 41：處理中時，各種放進按鈕的內容都收起來，只剩轉圈與 loadingText；名稱照規則 */
@Component({
  standalone: true,
  imports: [ButtonComponent],
  template: `
    <app-button class="text" text="完成" [loading]="loading"></app-button>
    <app-button class="lt" text="完成" loadingText="處理中…" [loading]="loading"></app-button>
    <app-button class="icon" leftIcon="Plus" ariaLabel="新增" [loading]="loading"></app-button>
    <app-button class="desc" text="完成" description="送出後無法修改" loadingText="處理中…" [loading]="loading"></app-button>
    <app-button class="sc" text="完成" shortcut="Ctrl+Enter" [loading]="loading"></app-button>
    <app-button class="descKeep" text="完成" description="送出後無法修改" [loading]="loading"></app-button>
    <app-button class="labels" text="篩選" [leftLabel]="{ text: '新', color: 'Blue' }" [centerLabel]="{ text: '常用', color: 'Grey25' }" [rightLabel]="{ text: '3', color: 'White' }" [loading]="loading"></app-button>
    <app-button class="full" text="完成" [fullWidth]="true" loadingText="處理中…" [loading]="loading"></app-button>
    <app-button class="slot" [loading]="loading"><strong>匯入</strong></app-button>
    <app-button class="textDis" text="完成" [disabled]="true" [loading]="loading"></app-button>
  `,
})
class ContentHostComponent {
  loading = false;
}

describe('ButtonComponent — 處理中時放進去的內容', () => {
  let fixture: ComponentFixture<ContentHostComponent>;
  const btn = (cls: string) => (fixture.nativeElement as HTMLElement).querySelector(`app-button.${cls} button.btn`) as HTMLButtonElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ContentHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(ContentHostComponent);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  /** 眼睛看得到的字：拿掉看不見的 .btn__sr 再算 */
  const visible = (b: HTMLElement) => {
    const c = b.cloneNode(true) as HTMLElement;
    c.querySelectorAll('.btn__sr, [aria-hidden="true"]').forEach((n) => n.remove());
    return c.textContent!.replace(/\s+/g, ' ').trim();
  };
  /** 報讀念的名稱（簡化版）：有 aria-label 用它，否則用不是 aria-hidden 的字 */
  const accName = (b: HTMLElement) => {
    if (b.getAttribute('aria-label')) return b.getAttribute('aria-label')!;
    const c = b.cloneNode(true) as HTMLElement;
    c.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    return c.textContent!.replace(/\s+/g, ' ').trim();
  };

  const cases: Array<[string, string, string | null]> = [
    // [情況, 處理中看得到的字, 處理中的名稱：null 表示跟處理前一樣]
    ['text', '', null],
    ['lt', '處理中…', '處理中…'],
    ['icon', '', null],
    ['desc', '處理中…', '處理中…'],
    ['descKeep', '', null],
    ['sc', '', null],
    ['labels', '', null],
    ['full', '處理中…', '處理中…'],
    ['slot', '', null],
  ];
  for (const [cls, shown, name] of cases) {
    it(`${cls}：處理中只看得到轉圈${shown ? '與「' + shown + '」' : ''}，名稱${name ? '是「' + name + '」' : '跟處理前一樣'}；結束後內容回來`, () => {
      const before = btn(cls).textContent!.trim();
      const nameBefore = accName(btn(cls));
      expect(nameBefore).withContext('處理前有名稱').not.toBe('');
      fixture.componentInstance.loading = true;
      fixture.detectChanges();
      const b = btn(cls);
      expect(b.querySelector('.btn__spinner')).withContext('有轉圈').not.toBeNull();
      expect(visible(b)).withContext('看得到的字').toBe(shown);
      expect(accName(b)).withContext('名稱').toBe(name ?? nameBefore);
      expect(b.querySelector('app-icon')).withContext('圖示換成轉圈').toBeNull();
      b.querySelectorAll('.btn__sr').forEach((n) => {
        const r = (n as HTMLElement).getBoundingClientRect();
        expect(r.width <= 1 && r.height <= 1).withContext('收起來的內容看不見').toBeTrue();
      });
      expect(b.hasAttribute('disabled')).toBe(false);
      fixture.componentInstance.loading = false;
      fixture.detectChanges();
      expect(btn(cls).textContent!.trim()).toBe(before);
      expect(accName(btn(cls))).toBe(nameBefore);
      expect(btn(cls).querySelector('.btn__sr')).withContext('結束後沒有收起來的內容').toBeNull();
    });
  }

  // 同時設了 disabled：以 disabled 為準（原生停用），名稱一樣保留。改之前處理中把字拿掉，名稱是空的
  it('disabled＋loading：原生停用，看得到的只有轉圈，名稱跟處理前一樣', () => {
    const nameBefore = accName(btn('textDis'));
    expect(nameBefore).toBe('完成');
    fixture.componentInstance.loading = true;
    fixture.detectChanges();
    const b = btn('textDis');
    expect(b.disabled).withContext('原生停用').toBeTrue();
    expect(b.querySelector('.btn__spinner')).not.toBeNull();
    expect(visible(b)).toBe('');
    expect(accName(b)).toBe(nameBefore);
  });
});
