import { TestBed, ComponentFixture } from '@angular/core/testing';
import { LabelComponent } from './label.component';

describe('LabelComponent', () => {
  let fixture: ComponentFixture<LabelComponent>;
  let component: LabelComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LabelComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LabelComponent);
    component = fixture.componentInstance;
  });

  it('預設不換行：hostClasses 不含 label--wrap', () => {
    expect(component.hostClasses['label--wrap']).toBeFalsy();
  });

  it('wrap=true 時套用 label--wrap，允許長文字折行', () => {
    component.wrap = true;
    expect(component.hostClasses['label--wrap']).toBeTrue();
  });

  it('wrap=true 的 label 實際 computed white-space 不是 nowrap（外框換行修正）', () => {
    component.wrap = true;
    component.text = '使用者回饋：希望下個版本能支援批次匯入與匯出，並保留目前設定好的篩選條件。';
    fixture.detectChanges();
    const labelEl = fixture.nativeElement.querySelector('.label') as HTMLElement;
    expect(getComputedStyle(labelEl).whiteSpace).not.toBe('nowrap');
  });
});

describe('LabelComponent — 類別標示 variant（Purple / GreenOutline）', () => {
  let fixture: ComponentFixture<LabelComponent>;
  let component: LabelComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LabelComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LabelComponent);
    component = fixture.componentInstance;
  });

  it('Purple：實心紫底白字', () => {
    component.color = 'Purple';
    expect(component.hostClasses['label--purple']).toBeTrue();
    expect(component.textClass).toBe('text--white');
    expect(component.iconColorClass).toBe('icon--white');
  });

  it('GreenOutline：白底綠框綠字', () => {
    component.color = 'GreenOutline';
    expect(component.hostClasses['label--green-outline']).toBeTrue();
    expect(component.textClass).toBe('text--green');
    expect(component.iconColorClass).toBe('icon--green');
  });

  it('GreenOutline 的字重 600 由 DS 這一格提供，不需呼叫端補', () => {
    component.color = 'GreenOutline';
    component.size = 'S';
    component.text = '精選';
    fixture.detectChanges();
    const textEl = fixture.nativeElement.querySelector('.label__text') as HTMLElement;
    expect(getComputedStyle(textEl).fontWeight).toBe('600');
  });

  it('GreenOutline 框與字同色（#5a8c2c）', () => {
    component.color = 'GreenOutline';
    component.text = '精選';
    fixture.detectChanges();
    const labelEl = fixture.nativeElement.querySelector('.label') as HTMLElement;
    const textEl = fixture.nativeElement.querySelector('.label__text') as HTMLElement;
    expect(getComputedStyle(labelEl).borderTopColor).toBe('rgb(90, 140, 44)');
    expect(getComputedStyle(textEl).color).toBe('rgb(90, 140, 44)');
  });

  it('Salmon90：深鮭魚底（#794234）白字，跟 Salmon 分得開', () => {
    component.color = 'Salmon90';
    component.text = '標籤';
    expect(component.hostClasses['label--salmon90']).toBeTrue();
    expect(component.textClass).toBe('text--white');
    expect(component.iconColorClass).toBe('icon--white');
    fixture.detectChanges();
    const labelEl = fixture.nativeElement.querySelector('.label') as HTMLElement;
    expect(getComputedStyle(labelEl).backgroundColor).toBe('rgb(121, 66, 52)');
  });

  it('Grey80：深灰底（#686868）白字、白色圖示，每個尺寸的字 ≥ 4.5:1、圖示 ≥ 3:1', () => {
    component.color = 'Grey80';
    expect(component.hostClasses['label--grey80']).toBeTrue();
    expect(component.textClass).toBe('text--white');
    expect(component.iconColorClass).toBe('icon--white');

    const rgb = (c: string) => (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
    const lum = (c: string) => {
      const [r, g, b] = rgb(c).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const host = document.createElement('div');
    document.body.appendChild(host);
    try {
      const measure = (color: string, size: string) => {
        const f = TestBed.createComponent(LabelComponent);
        f.componentRef.setInput('color', color);
        f.componentRef.setInput('size', size);
        f.componentRef.setInput('text', '標籤');
        f.componentRef.setInput('leftIconName', 'Close');
        host.appendChild(f.nativeElement);
        f.detectChanges();
        const box = f.nativeElement.querySelector('.label') as HTMLElement;
        // 圖示量 SVG 裡每個圖形實際畫出來的顏色（stroke、fill 去掉 none），不是外層 span 的 color
        const painted = (Array.from(box.querySelectorAll('.label__icon svg *')) as SVGElement[]).flatMap((el) => {
          const st = getComputedStyle(el);
          return [st.stroke, st.fill].filter((c) => c && c !== 'none');
        });
        return {
          bg: getComputedStyle(box).backgroundColor,
          text: getComputedStyle(box.querySelector('.label__text') as HTMLElement).color,
          painted,
        };
      };
      for (const size of ['L', 'M', 'S', 'XS', 'XXS']) {
        const { bg, text, painted } = measure('Grey80', size);
        expect(bg).withContext(size).toBe('rgb(104, 104, 104)');
        expect(text).withContext(size).toBe('rgb(255, 255, 255)');
        expect(painted.length).withContext(`${size} 圖示沒畫出任何圖形`).toBeGreaterThan(0);
        expect(new Set(painted)).withContext(`${size} 圖示`).toEqual(new Set(['rgb(255, 255, 255)']));
        expect(ratio(text, bg)).withContext(`${size} 字`).toBeGreaterThanOrEqual(4.5);
        for (const c of new Set(painted)) expect(ratio(c, bg)).withContext(`${size} 圖示`).toBeGreaterThanOrEqual(3);
      }
    } finally {
      host.remove();
    }
  });

  it('Grey80 的底色讀 --label/grey-80：token 改值時跟著變；token 不存在時用備用色 #686868', () => {
    // 上一條量到 #686868，分不出是 token 給的還是備用色給的。這裡在外層把 token 改掉：
    // 樣式裡的變數名打錯，底色就不會跟著變；把 token 設成 initial（等於沒定義），量到的就是備用色，備用色寫錯會被抓到
    const host = document.createElement('div');
    document.body.appendChild(host);
    try {
      const bgWith = (token: string | null) => {
        if (token === null) host.style.removeProperty('--label/grey-80');
        else host.style.setProperty('--label/grey-80', token);
        const f = TestBed.createComponent(LabelComponent);
        f.componentRef.setInput('color', 'Grey80');
        host.appendChild(f.nativeElement);
        f.detectChanges();
        const bg = getComputedStyle(f.nativeElement.querySelector('.label') as HTMLElement).backgroundColor;
        f.destroy();
        return bg;
      };
      expect(bgWith('rgb(1, 2, 3)')).withContext('token 改值，底色要跟著變').toBe('rgb(1, 2, 3)');
      expect(bgWith('initial')).withContext('token 不存在，用備用色').toBe('rgb(104, 104, 104)');
      // 本體 core.scss 有載入：沒有蓋掉時，量到的是本體 token 的值
      expect(bgWith(null)).withContext('本體 token 的值').toBe('rgb(104, 104, 104)');
      expect(getComputedStyle(document.documentElement).getPropertyValue('--label/grey-80').trim())
        .withContext('本體 core.scss 要有 --label/grey-80').toBe('#686868');
    } finally {
      host.remove();
    }
  });

  it('三張顏色對照表的 key 完全一致——新增 variant 只改其中一張會被抓出來', () => {
    const colorKeys = Object.keys((component as any).COLOR_CSS).sort();
    const textKeys  = Object.keys((component as any).TEXT_CLASS).sort();
    const iconKeys  = Object.keys((component as any).ICON_CLASS).sort();
    expect(textKeys).toEqual(colorKeys);
    expect(iconKeys).toEqual(colorKeys);
  });

  it('每個 variant 都解析得出 class，不會產生 undefined', () => {
    const colors = Object.keys((component as any).COLOR_CSS) as (typeof component.color)[];
    for (const c of colors) {
      component.color = c;
      expect(Object.keys(component.hostClasses)).not.toContain('undefined');
      expect(component.textClass).toBeDefined();
      expect(component.iconColorClass).toBeDefined();
    }
  });
});

/**
 * 本體規格 label.ts 的「部位」「狀態」「無障礙」「不要這樣做」寫明的畫面與報讀。
 */
describe('LabelComponent — 規格寫明的部位、狀態與報讀', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LabelComponent] }).compileComponents();
  });

  afterEach(() => document.body.querySelectorAll('.label-test-host').forEach((el) => el.remove()));

  function render(inputs: Record<string, unknown> = {}, width?: number) {
    const f = TestBed.createComponent(LabelComponent);
    for (const [key, value] of Object.entries(inputs)) f.componentRef.setInput(key, value);
    const wrap = document.createElement('div');
    wrap.className = 'label-test-host';
    if (width) wrap.style.width = `${width}px`;
    wrap.appendChild(f.nativeElement);
    document.body.appendChild(wrap);
    f.detectChanges();
    const host = f.nativeElement as HTMLElement;
    return { host, box: host.querySelector('.label') as HTMLElement };
  }

  /** 圖示裡每個圖形實際畫出來的顏色（stroke、fill 去掉 none） */
  const paintedColors = (icon: Element) =>
    (Array.from(icon.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse')) as SVGElement[]).flatMap((el) => {
      const s = getComputedStyle(el);
      return [s.stroke, s.fill].filter((c) => c && c !== 'none');
    });

  const LONG = '這是一段比外層還要寬很多的標籤文字，用來看換行與截斷';

  it('外框圓角 4px；內距 L > M > S > XS = XXS；XXS 的字 12px、500', () => {
    const pad = (size: string) => {
      const s = getComputedStyle(render({ size }).box);
      return parseFloat(s.paddingTop) + parseFloat(s.paddingLeft);
    };
    expect(getComputedStyle(render().box).borderTopLeftRadius).toBe('4px');
    expect(pad('L')).toBeGreaterThan(pad('M'));
    expect(pad('M')).toBeGreaterThan(pad('S'));
    expect(pad('S')).toBeGreaterThan(pad('XS'));
    expect(pad('XS')).toBe(pad('XXS'));
    const text = getComputedStyle(render({ size: 'XXS' }).box.querySelector('.label__text') as HTMLElement);
    expect(text.fontSize).toBe('12px');
    expect(text.fontWeight).toBe('500');
  });

  it('外框形狀：預設 shape 是 default（圓角 4px）；round 是全圓角 999px', () => {
    expect(getComputedStyle(render().box).borderTopLeftRadius).toBe('4px');
    expect(getComputedStyle(render({ shape: 'default' }).box).borderTopLeftRadius).toBe('4px');
    for (const size of ['L', 'M', 'S', 'XS', 'XXS']) {
      expect(getComputedStyle(render({ shape: 'round', size }).box).borderTopLeftRadius).withContext(size).toBe('999px');
    }
  });

  it('全圓角的左右內距至少 8px，字不貼到圓弧；上下內距跟方角一樣', () => {
    // 一畫完就把數字讀出來：computed style 是活的，之後再畫別的標籤時不一定還讀得到
    const pad = (inputs: Record<string, unknown>) => {
      const st = getComputedStyle(render(inputs).box);
      return { l: parseFloat(st.paddingLeft), r: parseFloat(st.paddingRight), t: st.paddingTop };
    };
    for (const size of ['L', 'M', 'S', 'XS', 'XXS']) {
      const sq = pad({ size });
      const rd = pad({ size, shape: 'round' });
      const want = Math.max(8, sq.l);
      expect(rd.l).withContext(`${size} 左`).toBe(want);
      expect(rd.r).withContext(`${size} 右`).toBe(want);
      expect(rd.t).withContext(`${size} 上`).toBe(sq.t);
    }
  });

  it('全圓角的有框標籤（White）框也是全圓角', () => {
    const s = getComputedStyle(render({ shape: 'round', color: 'White' }).box);
    expect(s.borderTopLeftRadius).toBe('999px');
    expect(s.borderTopWidth).toBe('1px');
  });

  it('預設文字是「Label」', () => {
    expect(render().box.querySelector('.label__text')!.textContent!.trim()).toBe('Label');
  });

  it('左側圖示：showLeftIcon 畫內建打勾，16px', () => {
    const icons = render({ showLeftIcon: true }).box.querySelectorAll('.label__icon');
    expect(icons.length).toBe(1);
    expect(icons[0].querySelector('app-icon')).toBeNull();
    const svg = icons[0].querySelector('svg')!;
    expect(svg.querySelectorAll('path').length).toBeGreaterThan(0);
    expect(svg.getBoundingClientRect().width).toBe(16);
  });

  it('左側圖示：只給 leftIconName 就畫那個圖示（圖形不是空的），16px', () => {
    const icons = render({ leftIconName: 'Close' }).box.querySelectorAll('.label__icon');
    expect(icons.length).toBe(1);
    const appIcon = icons[0].querySelector('app-icon') as HTMLElement;
    expect(appIcon).not.toBeNull();
    expect(appIcon.querySelector('svg')!.childElementCount).toBeGreaterThan(0);
    expect(appIcon.getBoundingClientRect().width).toBe(16);
  });

  it('showLeftIcon 與 leftIconName 同時設 → 只畫 leftIconName 的圖示，不畫內建打勾', () => {
    const icons = render({ showLeftIcon: true, leftIconName: 'Close' }).box.querySelectorAll('.label__icon');
    expect(icons.length).toBe(1);
    expect(icons[0].querySelector('app-icon')).not.toBeNull();
    expect(icons[0].querySelector(':scope > svg')).toBeNull();
  });

  it('左右圖示畫出來的顏色等於文字色（內建打勾、leftIconName、三個點）', () => {
    for (const color of ['Red', 'SoftBlue', 'GreenOutline']) {
      for (const inputs of [{ showLeftIcon: true, showRightIcon: true }, { leftIconName: 'Close' }]) {
        const { box } = render({ color, ...inputs });
        const textColor = getComputedStyle(box.querySelector('.label__text') as HTMLElement).color;
        box.querySelectorAll('.label__icon').forEach((icon) => {
          const painted = paintedColors(icon);
          expect(painted.length).withContext(`${color} 沒畫出任何圖形`).toBeGreaterThan(0);
          expect(new Set(painted)).withContext(`${color} ${JSON.stringify(inputs)}`).toEqual(new Set([textColor]));
        });
      }
    }
  });

  it('編號：16px 的小圓，裡面固定是「01」；白底上是深灰圓白字，不跟底色混色', () => {
    const badge = render({ showNumberedList: true, text: '第三項', color: 'White' }).box.querySelector('.label__number-badge') as HTMLElement;
    expect(badge.textContent!.trim()).toBe('01');
    expect(badge.getBoundingClientRect().width).toBe(16);
    const s = getComputedStyle(badge);
    expect(s.backgroundColor).toBe('rgb(104, 104, 104)');
    expect(s.color).toBe('rgb(255, 255, 255)');
    expect(s.mixBlendMode).toBe('normal');
  });

  it('編號：反白的六種標籤，圓形是標籤的字色、數字是標籤的底色；數字都有 4.5:1', () => {
    const lum = (c: string) => {
      const [r, g, b] = c.match(/\d+/g)!.map((v) => { const x = +v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const INVERTED = ['Salmon90', 'Grey80', 'Error', 'Purple', 'KanbanArchiving', 'KanbanArchived'];
    const colors = Object.keys((TestBed.createComponent(LabelComponent).componentInstance as unknown as { COLOR_CSS: Record<string, string> }).COLOR_CSS);
    for (const color of colors) {
      const { box } = render({ color: color as LabelComponent['color'], showNumberedList: true });
      const dot = getComputedStyle(box.querySelector('.label__number-badge')!);
      expect(ratio(dot.backgroundColor, dot.color)).withContext(color).toBeGreaterThanOrEqual(4.5);
      if (INVERTED.includes(color)) {
        const label = box.matches('.label') ? box : box.querySelector('.label')!;
        expect(dot.backgroundColor).withContext(color).toBe(getComputedStyle(box.querySelector('.label__text')!).color);
        expect(dot.color).withContext(color).toBe(getComputedStyle(label).backgroundColor);
      }
    }
  });

  it('編號的數字往上提，抵銷字型在行框裡偏低', () => {
    const badge = render({ showNumberedList: true, color: 'White' }).box.querySelector('.label__number-badge') as HTMLElement;
    const mid = (e: Element) => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2; };
    expect(mid(badge) - mid(badge.querySelector('.label__number')!)).toBeCloseTo(0.9, 1);
  });

  it('右側圖示是三個點', () => {
    expect(render({ showRightIcon: true }).box.querySelectorAll('.label__icon circle').length).toBe(3);
  });

  it('單行（預設）：不換行、不縮小，比外層寬也照樣撐寬', () => {
    const { box } = render({ text: LONG }, 100);
    expect(box.getBoundingClientRect().width).toBeGreaterThan(100);
    expect(box.getBoundingClientRect().height).toBeLessThan(40);
  });

  it('換行：最寬到外層的寬，放不下換行', () => {
    const { box } = render({ text: LONG, wrap: true }, 100);
    expect(box.getBoundingClientRect().width).toBeLessThanOrEqual(100);
    expect(box.getBoundingClientRect().height).toBeGreaterThan(40);
  });

  it('截斷：最寬到外層的寬，多的字變「…」，文字內容仍是全文', () => {
    const { box } = render({ text: LONG, truncate: true }, 100);
    const text = box.querySelector('.label__text') as HTMLElement;
    expect(box.getBoundingClientRect().width).toBeLessThanOrEqual(100);
    expect(getComputedStyle(text).textOverflow).toBe('ellipsis');
    expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
    expect(text.textContent!.trim()).toBe(LONG);
  });

  it('沒有 role 與 aria-* 屬性；只有 leftIconName 的圖示 aria-hidden', () => {
    const { host } = render({ leftIconName: 'Close', showNumberedList: true, showRightIcon: true });
    const all = [host, ...Array.from(host.querySelectorAll('*'))];
    const owners = all.filter((el) => Array.from(el.attributes).some((a) => a.name === 'role' || a.name.startsWith('aria-')));
    expect(owners.map((el) => el.tagName.toLowerCase())).toEqual(['svg']);
    expect(owners[0].closest('app-icon')).not.toBeNull();
    expect(owners[0].getAttribute('aria-hidden')).toBe('true');
  });

  it('內建打勾與三個點的 svg 沒有 aria-hidden，也沒有名稱（規格照這個寫）', () => {
    const { box } = render({ showLeftIcon: true, showRightIcon: true });
    const svgs = Array.from(box.querySelectorAll('.label__icon > svg'));
    expect(svgs.length).toBe(2);
    for (const svg of svgs) {
      expect(svg.hasAttribute('aria-hidden')).toBeFalse();
      expect(svg.hasAttribute('aria-label')).toBeFalse();
      expect(svg.querySelector('title')).toBeNull();
    }
  });
});

describe('LabelComponent — 放在會把文字變數換成白色的底上（選單項目、結果清單的列滑過或選中）', () => {
  // 選單項目、結果清單的列、選單裡的 ghost 按鈕在實心底狀態把 --text/body、--text/title、--text/body-light 換成白
  const WHITE = 'rgb(255, 255, 255)';
  const CLEAR = ['LightWhite', 'Transparent', 'GreyOutline'];

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LabelComponent] }).compileComponents();
  });

  function measure(color: string, swapVars: boolean): { text: string; icon: string; bg: string } {
    const wrap = document.createElement('div');
    if (swapVars) {
      wrap.style.setProperty('--text/body', WHITE);
      wrap.style.setProperty('--text/title', WHITE);
      wrap.style.setProperty('--text/body-light', WHITE);
    }
    document.body.appendChild(wrap);
    const fixture = TestBed.createComponent(LabelComponent);
    fixture.componentInstance.color = color as LabelComponent['color'];
    fixture.componentInstance.text = '標籤';
    fixture.componentInstance.showRightIcon = true;
    fixture.detectChanges();
    wrap.appendChild(fixture.nativeElement as HTMLElement);
    const root = (fixture.nativeElement as HTMLElement).querySelector('.label') as HTMLElement;
    const out = {
      text: getComputedStyle(root.querySelector('.label__text')!).color,
      icon: getComputedStyle(root.querySelector('.label__icon')!).color,
      bg: getComputedStyle(root).backgroundColor,
    };
    fixture.destroy();
    wrap.remove();
    return out;
  }

  it('編號：透明底的標籤用那一列給的兩個顏色反白；有自己底色的標籤不變', () => {
    const dot = (color: string) => {
      const wrap = document.createElement('div');
      wrap.style.setProperty('--label-dot-bg', WHITE);
      wrap.style.setProperty('--label-dot-text', 'rgb(40, 126, 169)');
      document.body.appendChild(wrap);
      const fixture = TestBed.createComponent(LabelComponent);
      fixture.componentInstance.color = color as LabelComponent['color'];
      fixture.componentInstance.showNumberedList = true;
      fixture.detectChanges();
      wrap.appendChild(fixture.nativeElement as HTMLElement);
      const s = getComputedStyle((fixture.nativeElement as HTMLElement).querySelector('.label__number-badge')!);
      const out = [s.backgroundColor, s.color];
      fixture.destroy();
      wrap.remove();
      return out;
    };
    for (const c of CLEAR) expect(dot(c)).withContext(c).toEqual([WHITE, 'rgb(40, 126, 169)']);
    for (const c of ['White', 'Grey25', 'SoftBlue', 'KanbanDraft']) expect(dot(c)).withContext(c).toEqual(['rgb(104, 104, 104)', WHITE]);
  });

  it('每一種顏色：有自己底色的標籤字與圖示不變；透明底（LightWhite、Transparent、GreyOutline）的字與圖示跟著變白', () => {
    const colors = Object.keys((TestBed.createComponent(LabelComponent).componentInstance as unknown as { COLOR_CSS: Record<string, string> }).COLOR_CSS);
    expect(colors.length).toBeGreaterThan(20);
    for (const c of colors) {
      const before = measure(c, false);
      const after = measure(c, true);
      if (CLEAR.includes(c)) {
        expect(before.bg).withContext(`${c} 是透明底`).toBe('rgba(0, 0, 0, 0)');
        expect(after.text).withContext(`${c} 字`).toBe(WHITE);
        expect(after.icon).withContext(`${c} 圖示`).toBe(WHITE);
      } else {
        expect(before.bg).withContext(`${c} 有自己的底色`).not.toBe('rgba(0, 0, 0, 0)');
        expect(after.text).withContext(`${c} 字`).toBe(before.text);
        expect(after.icon).withContext(`${c} 圖示`).toBe(before.icon);
        expect(after.bg).withContext(`${c} 底`).toBe(before.bg);
      }
    }
  });
});
