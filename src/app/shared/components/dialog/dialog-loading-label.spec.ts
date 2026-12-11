import { ApplicationRef, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DialogComponent } from './dialog.component';

/**
 * loadingLabel：讀取中念給報讀軟體聽的話，原樣傳給確認鈕（app-button 的 loadingLabel）。
 * 報讀區要在打開時就已經存在而且是空的，讀取中才填字（報讀軟體只念已經在畫面上的區域裡新出現的字）；
 * 要在 role="dialog" 的卡片裡面（aria-modal 打開時，卡片外的內容報讀軟體不認）。
 * Warning、Normal 兩種外觀的確認鈕是分開的兩顆，各測一次。
 */
@Component({
  standalone: true,
  imports: [DialogComponent],
  template: `
    <app-dialog [isOpen]="open" header="確認" content="內容" [propClass]="propClass"
                [loading]="loading" [loadingLabel]="loadingLabel"></app-dialog>
  `,
})
class LoadingLabelHostComponent {
  open = false;
  propClass: 'Warning' | 'Normal' = 'Warning';
  loading = false;
  loadingLabel = '處理中';
}

describe('DialogComponent — loadingLabel（讀取中念給報讀軟體聽的話）', () => {
  let fixture: ComponentFixture<LoadingLabelHostComponent>;
  let host: LoadingLabelHostComponent;
  let appRef: ApplicationRef;

  const dialog = () => document.querySelector('app-dialog') as HTMLElement;
  const card = () => dialog().querySelector('[role="dialog"]') as HTMLElement | null;
  const statuses = () => Array.from(dialog().querySelectorAll('[role="status"]')) as HTMLElement[];
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function settle(): Promise<void> {
    fixture.detectChanges();
    appRef.tick();
    await wait(0);
    fixture.detectChanges();
    appRef.tick();
    await fixture.whenStable();
  }

  async function set(changes: Partial<LoadingLabelHostComponent>): Promise<void> {
    Object.assign(host, changes);
    await settle();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LoadingLabelHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(LoadingLabelHostComponent);
    host = fixture.componentInstance;
    appRef = TestBed.inject(ApplicationRef);
    document.body.appendChild(fixture.nativeElement);
    await settle();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('body > app-dialog').forEach((el) => el.remove());
  });

  for (const propClass of ['Warning', 'Normal'] as const) {
    it(`${propClass}：打開時卡片裡已經有一個空的 status；讀取中填入 loadingLabel，結束清空，一直是同一個元素`, async () => {
      await set({ propClass, open: true });
      const before = statuses();
      expect(before.length).withContext('只有一個報讀區').toBe(1);
      const status = before[0];
      expect(card()!.contains(status)).withContext('在 role="dialog" 的卡片裡面').toBeTrue();
      expect(status.closest('.dialog-actions')).withContext('在按鈕列裡（確認鈕旁）').not.toBeNull();
      expect(status.textContent!.trim()).withContext('還沒讀取中是空的').toBe('');

      await set({ loading: true });
      expect(statuses()).toEqual([status]);
      expect(status.textContent!.trim()).toBe('處理中');

      await set({ loading: false });
      expect(statuses()).toEqual([status]);
      expect(status.textContent!.trim()).toBe('');
    });
  }

  it('沒設 loadingLabel：沒有報讀區，讀取中也不念（跟加這個屬性之前一樣）', async () => {
    await set({ loadingLabel: '', open: true });
    expect(statuses().length).toBe(0);
    await set({ loading: true });
    expect(statuses().length).toBe(0);
  });

  it('關閉的同一刻把 loadingLabel 清掉：淡出期間報讀區還是原本的字（畫面用關閉當下的快照）', async () => {
    await set({ open: true, loading: true });
    expect(statuses()[0].textContent!.trim()).toBe('處理中');
    await set({ open: false, loadingLabel: '' });
    expect(card()).withContext('還在淡出').not.toBeNull();
    expect(statuses().length).withContext('報讀區沒有在淡出中被拿掉').toBe(1);
    expect(statuses()[0].textContent!.trim()).toBe('處理中');
  });
});
