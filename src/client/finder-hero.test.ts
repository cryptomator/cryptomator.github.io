import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinderFlap, initFinderHero } from './finder-hero';

function render() {
  document.body.innerHTML = `
    <div class="finder-hero is-locked">
      <span data-finder-provider-name>Google Drive</span><img data-finder-provider-icon src="/img/clouds/google-drive.svg">
      <span class="finder-flap" data-locked="T6KQ3ZVW9J2RXA5M4YD7CB" data-unlocked="Taxes">T6KQ3ZVW9J2RXA5M4YD7CB</span>
      <span class="finder-flap" data-locked="&mdash;" data-unlocked="2.4 MB">&mdash;</span>
    </div>`;
}

const reducedMotion = (matches: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches })),
  );

describe('finder hero', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    let frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    vi.stubGlobal('flushFrames', () => {
      for (let i = 0; i < 100 && frames.length; i++) {
        const pending = frames;
        frames = [];
        pending.forEach((callback) => callback(0));
      }
      return frames.length;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const flush = () => (globalThis as unknown as { flushFrames: () => number }).flushFrames();

  it('flaps to the target text, padding a shrinking string away, and stops animating', () => {
    render();
    const el = document.querySelector<HTMLElement>('.finder-flap')!;
    new FinderFlap(el).show(false);
    expect(flush()).toBe(0);
    expect(el.textContent).toBe('Taxes');
  });

  it('flaps back to the locked text', () => {
    render();
    const el = document.querySelector<HTMLElement>('.finder-flap')!;
    const flap = new FinderFlap(el);
    flap.show(false);
    flush();
    flap.show(true);
    flush();
    expect(el.textContent).toBe('T6KQ3ZVW9J2RXA5M4YD7CB');
  });

  it('renders the unlocked end state under reduced motion', () => {
    render();
    reducedMotion(true);
    initFinderHero();
    expect(document.querySelector('.finder-hero')!.classList.contains('is-locked')).toBe(false);
    expect([...document.querySelectorAll('.finder-flap')].map((el) => el.textContent)).toEqual(['Taxes', '2.4 MB']);
  });

  it('alternates between locked and unlocked and rotates the provider', () => {
    render();
    reducedMotion(false);
    initFinderHero();
    vi.advanceTimersByTime(5000);
    expect(document.querySelector('.finder-hero')!.classList.contains('is-locked')).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(document.querySelector('.finder-hero')!.classList.contains('is-locked')).toBe(true);
    expect(document.querySelector('[data-finder-provider-name]')!.textContent).toBe('iCloud Drive');
  });
});
