import { ComponentFixture, TestBed } from '@angular/core/testing';
import { KeycapComponent } from './keycap.component';
import { KeyPlatform, isApplePlatform, keyFace, keyName } from './key-name';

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

  it('auto 看使用者的作業系統', () => {
    expect(keyFace('Mod')).toBe(keyFace('Mod', isApplePlatform() ? 'mac' : 'other'));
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
  const spoken = () => host.querySelector('.ds-keycap__sr')!.textContent;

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
