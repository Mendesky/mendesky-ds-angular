import { ComponentFixture, TestBed } from '@angular/core/testing';
import { KeycapComponent } from './keycap.component';
import { KeyPlatform, isApplePlatform, keyFace, keyName, splitKeys } from './key-name';

describe('keyFace／keyName', () => {
  it('依鍵盤換鍵名', () => {
    for (const k of ['Mod', '⌘', 'cmd']) {
      expect(keyFace(k, 'mac')).withContext(k).toBe('⌘');
      expect(keyFace(k, 'other')).withContext(k).toBe('Ctrl');
    }
    expect([keyFace('Alt', 'mac'), keyFace('⌥', 'other')]).toEqual(['⌥', 'Alt']);
    expect([keyFace('Ctrl', 'mac'), keyFace('Ctrl', 'other')]).toEqual(['⌃', 'Ctrl']);
  });

  it('不認得的鍵原樣顯示，單一英文字母轉大寫', () => {
    expect([keyFace('n'), keyFace('F2'), keyFace('?'), keyFace('Home'), keyFace('constructor')])
      .toEqual(['N', 'F2', '?', 'Home', 'constructor']);
  });

  it('報讀名稱不含符號', () => {
    expect([keyName('⌘', 'mac'), keyName('⌘', 'other'), keyName('↑'), keyName('Enter'), keyName('⇧')])
      .toEqual(['Command', 'Control', '向上鍵', 'Enter', 'Shift']);
  });

  it('標點和 Mac 符號有名稱，不會把符號原樣交給報讀軟體', () => {
    expect(['?', '/', '+', ',', '⌫', '⇥', '⏎', '⎋'].map((k) => keyName(k, 'mac')))
      .toEqual(['問號', '斜線', '加號', '逗號', 'Delete', 'Tab', 'Enter', 'Escape']);
    expect([keyFace('⌫', 'other'), keyName('⌫', 'other'), keyFace('⇥', 'other')]).toEqual(['Backspace', 'Backspace', 'Tab']);
  });

  it('Meta 在 Windows 是 Win 鍵，不是 Ctrl', () => {
    expect([keyFace('Meta', 'mac'), keyFace('Meta', 'other'), keyName('Meta', 'other')]).toEqual(['⌘', 'Win', 'Windows']);
  });

  it('拆字串：結尾的「+」是「+」鍵，連寫的方向鍵一個一框', () => {
    expect(splitKeys('Mod++')).toEqual(['Mod', '+']);
    expect(splitKeys('⌘+')).toEqual(['⌘', '+']);
    expect(splitKeys('+')).toEqual(['+']);
    expect(splitKeys('↑↓')).toEqual(['↑', '↓']);
    expect(splitKeys('')).toEqual([]);
  });

  describe('auto 看使用者的作業系統', () => {
    const fake = (platform: string, uaPlatform?: string): void => {
      Object.defineProperty(navigator, 'platform', { configurable: true, get: () => platform });
      Object.defineProperty(navigator, 'userAgentData', {
        configurable: true, get: () => (uaPlatform === undefined ? undefined : { platform: uaPlatform }),
      });
    };
    // 蓋在 navigator 這個物件上，刪掉就露出瀏覽器原本的值
    afterEach(() => {
      delete (navigator as unknown as Record<string, unknown>)['platform'];
      delete (navigator as unknown as Record<string, unknown>)['userAgentData'];
    });

    const CASES: [string, string | undefined, boolean][] = [
      ['MacIntel', undefined, true], ['iPhone', undefined, true], ['iPad', undefined, true],
      ['Win32', undefined, false], ['Linux armv8l', undefined, false],
      ['', 'macOS', true], ['MacIntel', 'Windows', false], ['MacIntel', '', true],
    ];
    CASES.forEach(([platform, ua, apple]) => it(`platform=${platform || '空'}、userAgentData=${ua ?? '沒有'}`, () => {
      fake(platform, ua);
      expect(isApplePlatform()).toBe(apple);
      expect([keyFace('Mod'), keyName('Mod')]).toEqual(apple ? ['⌘', 'Command'] : ['Ctrl', 'Control']);
    }));
  });
});

describe('KeycapComponent', () => {
  let fixture: ComponentFixture<KeycapComponent>;
  let host: HTMLElement;

  function render(keys: string | string[], platform: KeyPlatform): void {
    fixture.componentRef.setInput('keys', keys);
    fixture.componentRef.setInput('platform', platform);
    fixture.detectChanges();
  }
  const caps = () => Array.from(host.querySelectorAll('kbd')).map((el) => el.textContent);
  /** 報讀文字：確定沒有被 aria-hidden、display、visibility 藏掉，而且畫面上看不到 */
  const spoken = () => {
    const el = host.querySelector<HTMLElement>('.ds-keycap__sr')!;
    expect(el.closest('[aria-hidden="true"]')).toBeNull();
    expect(el.checkVisibility({ checkVisibilityCSS: true } as CheckVisibilityOptions)).withContext('報讀軟體讀得到').toBeTrue();
    expect(el.getBoundingClientRect().width).withContext('畫面上看不到').toBeLessThanOrEqual(1);
    return el.textContent;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [KeycapComponent] });
    fixture = TestBed.createComponent(KeycapComponent);
    host = fixture.nativeElement;
  });

  it('一鍵一框，框不念，另外念按鍵名稱', () => {
    render('Mod+Shift+P', 'mac');
    expect(caps()).toEqual(['⌘', '⇧', 'P']);
    expect(host.querySelector('.ds-keycap')!.getAttribute('aria-hidden')).toBe('true');
    expect(spoken()).toBe('Command Shift P');

    render('Mod+Shift+P', 'other');
    expect(caps()).toEqual(['Ctrl', 'Shift', 'P']);
    expect(spoken()).toBe('Control Shift P');
  });

  it('看得懂連在一起的 Mac 寫法', () => {
    render('⌘N', 'other');
    expect(caps()).toEqual(['Ctrl', 'N']);
  });

  it('陣列可以放「+」鍵，重複的鍵也照畫', () => {
    render(['G', 'G', '+'], 'other');
    expect(caps()).toEqual(['G', 'G', '+']);
  });

  it('框高 16px，單一字母至少 16px 寬', () => {
    render('I', 'other');
    const box = host.querySelector('kbd')!.getBoundingClientRect();
    expect(box.height).toBe(16);
    expect(box.width).toBeGreaterThanOrEqual(16);
  });
});
