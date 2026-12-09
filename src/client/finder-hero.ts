/* One interval drives both halves of the effect: the per-element split-flap
   text here, and the `.is-locked` icon and panel swap done in CSS. */

interface FlapCell {
  from: string;
  to: string;
  start: number;
  end: number;
  char: string | null;
}

export class FinderFlap {
  private readonly lockedText: string;
  private readonly unlockedText: string;
  private readonly chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  private raf = 0;
  private queue: FlapCell[] = [];
  private frame = 0;

  constructor(private readonly el: HTMLElement) {
    this.lockedText = el.dataset.locked ?? '';
    this.unlockedText = el.dataset.unlocked ?? '';
  }

  show(locked: boolean) {
    const newText = locked ? this.lockedText : this.unlockedText;
    const oldText = this.el.textContent ?? '';
    const length = Math.max(oldText.length, newText.length);
    this.queue = [];
    for (let i = 0; i < length; i++) {
      const start = Math.floor(i * 0.8);
      this.queue.push({ from: oldText[i] || '', to: newText[i] || '', start, end: start + 8 + Math.floor(Math.random() * 8), char: null });
    }
    cancelAnimationFrame(this.raf);
    this.frame = 0;
    this.update();
  }

  update() {
    let output = '';
    let complete = 0;
    for (const item of this.queue) {
      if (this.frame >= item.end) {
        complete++;
        output += item.to;
      } else if (this.frame >= item.start) {
        if (!item.char || Math.random() < 0.35) {
          item.char = this.chars[Math.floor(Math.random() * this.chars.length)];
        }
        output += item.char;
      } else {
        output += item.from;
      }
    }
    this.el.textContent = output;
    if (complete < this.queue.length) {
      this.frame++;
      this.raf = requestAnimationFrame(() => this.update());
    }
  }
}

export function initFinderHero() {
  const root = document.querySelector('.finder-hero');
  if (!root) {
    return;
  }
  const flapElements = root.querySelectorAll<HTMLElement>('.finder-flap');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.remove('is-locked');
    flapElements.forEach((el) => (el.textContent = el.dataset.unlocked ?? ''));
    return;
  }
  const flaps = Array.from(flapElements, (el) => new FinderFlap(el));
  const providers = [
    { name: 'Google Drive', src: '/img/clouds/google-drive.svg' },
    { name: 'iCloud Drive', src: '/img/clouds/icloud.svg' },
    { name: 'OneDrive', src: '/img/clouds/onedrive.svg' },
    { name: 'Dropbox', src: '/img/clouds/dropbox.svg' },
  ];
  const providerName = root.querySelector<HTMLElement>('[data-finder-provider-name]')!;
  const providerIcon = root.querySelector<HTMLImageElement>('[data-finder-provider-icon]')!;
  let providerIndex = 0;
  let locked = true;
  setInterval(() => {
    locked = !locked;
    if (locked) {
      providerIndex = (providerIndex + 1) % providers.length;
      providerName.textContent = providers[providerIndex].name;
      providerIcon.src = providers[providerIndex].src;
    }
    root.classList.toggle('is-locked', locked);
    flaps.forEach((flap, index) => setTimeout(() => flap.show(locked), index * 140));
  }, 5000);
}
