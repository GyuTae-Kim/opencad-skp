/**
 * 619차: 이름표의 QR을 읽는 화면 — 휴대폰의 카메라나 사진에서 글을 꺼내 작업장 화면(shopview.ts)에 준다. 무엇인지 알아보는 것은 piecetag.ts다.
 *
 * - 읽는 것은 브라우저가 한다(BarcodeDetector). 없는 브라우저에서는 그렇다고 말하고 번호를 치게 한다. 다른 데로 그림을 보내지 않는다
 * - 카메라는 이 화면을 여는 동안만 켠다. 읽었거나 닫았거나 다른 앱으로 갔으면 끈다
 * - 한 번에 이름표가 둘 넘게 보이면 고르지 않는다: 카메라면 하나만 보이게 하라고 하고, 사진이면 어느 것인지 묻는다. 옆의 이름표를 표시하지 않게
 */
import { h } from './dom';
import type { Mixed } from './filetext';
import { mixNodes } from './i18n';
import { pickSkp } from './infotab';

interface Detector {
  detect(from: ImageBitmapSource): Promise<{ rawValue: string }[]>;
}
type Maker = { new (o: { formats: string[] }): Detector; getSupportedFormats?(): Promise<string[]> };
/** 이 브라우저가 QR을 읽나 */
async function reader(): Promise<Detector | null> {
  const Made = (globalThis as { BarcodeDetector?: Maker }).BarcodeDetector;
  if (!Made) return null;
  try {
    const formats = await Made.getSupportedFormats?.();
    return formats && !formats.includes('qr_code') ? null : new Made({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}
/** 그림에서 읽기 사이의 쉼(ms) */
const REST = 150;
const SKIP = { 'data-i18n-skip': '' };
export interface ScanHost {
  /** 읽은 글들 가운데 이 앱의 이름표들의 이름. 하나도 없으면 빈 목록 */
  known(texts: readonly string[]): { text: string; name: Mixed }[];
  /** 그 이름표로 간다 */
  found(text: string): void;
  /** 번호를 치는 칸으로 */
  type(): void;
}
export class Scan {
  readonly el: HTMLElement;
  private readonly video = h('video', { class: 'shop-video', playsinline: true, muted: true, 'aria-label': '카메라로 보는 모습', hidden: true }) as HTMLVideoElement;
  private readonly said = h('p', { class: 'shop-note scan-said', role: 'status' });
  private readonly picks = h('div', { class: 'shop-acts' });
  private readonly acts = h('div', { class: 'shop-acts' });
  private stream: MediaStream | null = null;
  private detector: Detector | null = null;
  private turn = 0;
  private gone = false;

  constructor(private readonly host: ScanHost) {
    this.el = h('div', { class: 'shop-scan-box' }, h('div', { class: 'shop-head' }, h('h3', { tabindex: '-1' }, 'QR로 찾기')), this.video, this.said, this.picks, this.acts, h('p', { class: 'hint' }, '이름표의 QR을 읽으면 그 한 장을 엽니다. 카메라로 본 것은 이 기기 밖으로 나가지 않고, 읽으면 카메라를 끕니다. 이름표에 QR이 없으면 「이름표 인쇄」에서 「QR 넣기」를 켜고 뽑으세요.'));
  }
  private tell(text: string): void {
    if (this.said.textContent !== text) this.said.replaceChildren(text);
  }
  private button(cls: string, name: string, run: () => void): HTMLButtonElement {
    const b = h('button', { class: `shop-btn ${cls}`, type: 'button', 'data-shop': cls }, name);
    b.addEventListener('click', run);
    return b;
  }
  async start(): Promise<void> {
    this.tell('QR을 읽을 준비를 하는 중…');
    this.detector = await reader();
    if (this.gone) return;
    const type = this.button('scan-type', '번호를 치기', () => this.host.type());
    if (!this.detector) {
      this.acts.replaceChildren(type);
      return this.tell('이 브라우저는 QR을 읽지 못합니다. 이름표의 번호를 「12 (3/4)」처럼 몇째까지 치면 같은 한 장으로 갑니다.');
    }
    const photo = this.button('scan-photo', '사진에서 읽기…', () => pickSkp(photo, (f) => void this.photo(f), 'image/*'));
    this.acts.replaceChildren(this.button('scan-camera', '카메라 켜기', () => void this.camera()), photo, type);
    await this.camera();
  }
  /** 카메라를 켜고 읽는다 */
  private async camera(): Promise<void> {
    this.halt();
    this.picks.replaceChildren();
    const { turn } = this;
    const alive = (): boolean => !this.gone && turn === this.turn;
    if (!navigator.mediaDevices?.getUserMedia) return this.tell('이 브라우저에서는 카메라를 쓸 수 없습니다. 사진에서 읽거나 번호를 치세요.');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch (e) {
      if (!alive()) return;
      const { name } = e as { name?: string };
      return this.tell(name === 'NotAllowedError' ? '카메라를 쓰도록 허락하지 않았습니다. 브라우저의 설정에서 허락하거나, 사진에서 읽거나, 번호를 치세요.' : name === 'NotFoundError' ? '카메라를 찾지 못했습니다. 사진에서 읽거나 번호를 치세요.' : '카메라를 켜지 못했습니다. 다른 앱이 쓰고 있는지 보세요. 사진에서 읽거나 번호를 쳐도 됩니다.');
    }
    if (!alive()) return stream.getTracks().forEach((t) => t.stop());
    this.stream = stream;
    this.video.hidden = false;
    this.video.srcObject = stream;
    this.tell('이름표의 QR을 비추세요.');
    await this.video.play().catch(() => {});
    while (alive()) {
      const texts = this.video.readyState < 2 ? [] : await this.detector!.detect(this.video).then((l) => l.map((x) => x.rawValue), () => []);
      if (!alive()) return;
      if (texts.length) {
        const known = this.host.known([...new Set(texts)]);
        if (known.length === 1) return this.go(known[0]!.text);
        this.tell(known.length ? '이름표가 둘 넘게 보입니다. 하나만 보이게 가까이 비추세요.' : '이 앱의 이름표가 아닌 QR입니다.');
      }
      await new Promise((ok) => { setTimeout(ok, REST); });
    }
  }
  private async photo(file: File): Promise<void> {
    this.halt();
    this.picks.replaceChildren();
    const { turn } = this;
    this.tell('사진에서 QR을 찾는 중…');
    let texts: string[] | null = null;
    try {
      const pic = await createImageBitmap(file);
      texts = (await this.detector!.detect(pic)).map((x) => x.rawValue);
      pic.close();
    } catch {
      // 그림이 아니거나 읽지 못하는 꼴이다
    }
    if (this.gone || turn !== this.turn) return;
    if (!texts) return this.tell('이 사진을 열지 못했습니다. 다른 사진을 고르거나 번호를 치세요.');
    if (!texts.length) return this.tell('사진에서 QR을 찾지 못했습니다. QR이 크고 또렷하게 나오게 다시 찍거나 번호를 치세요.');
    const known = this.host.known([...new Set(texts)]);
    if (known.length === 1) return this.go(known[0]!.text);
    if (!known.length) return this.tell('이 앱의 이름표가 아닌 QR입니다.');
    this.tell('사진에 이름표가 여럿 있습니다. 찾을 것을 고르세요.');
    this.picks.replaceChildren(...known.map((x, k) => { const b = this.button('scan-pick', '', () => this.go(x.text)); b.dataset.shop = `scan-pick-${k}`; b.append(h('span', SKIP, ...mixNodes(x.name))); return b; }));
    this.picks.querySelector<HTMLElement>('button')!.focus({ preventScroll: true });
  }
  private go(text: string): void {
    this.halt();
    this.host.found(text);
  }
  /** 카메라를 끈다 */
  halt(): void {
    this.turn++;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.video.hidden = true;
  }
  stop(): void {
    this.gone = true;
    this.halt();
  }
}
