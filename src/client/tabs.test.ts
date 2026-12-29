import { beforeEach, describe, expect, it } from 'vitest';
import { initTabs } from './tabs';

function render() {
  document.body.innerHTML = `
    <div id="tabs">
      <button data-tab-button="#paypal">PayPal</button>
      <button data-tab-button="#creditcard">Card</button>
      <div data-tab="#paypal">paypal panel</div>
      <div data-tab="#creditcard">card panel</div>
    </div>`;
  return document.getElementById('tabs')!;
}

const visible = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-tab]')].filter((panel) => !panel.hidden).map((panel) => panel.dataset.tab);
const active = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-tab-button][data-active]')].map((button) => button.dataset.tabButton);
const hashChanged = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

describe('initTabs', () => {
  beforeEach(() => {
    history.replaceState(null, '', '/donate/');
  });

  it('shows the default tab and writes it to the hash', () => {
    const root = render();
    initTabs(root, '#paypal');
    expect(location.hash).toBe('#paypal');
    expect(visible(root)).toEqual(['#paypal']);
    expect(active(root)).toEqual(['#paypal']);
  });

  it('deep-links to the tab the hash names', () => {
    history.replaceState(null, '', '/donate/#creditcard');
    const root = render();
    initTabs(root, '#paypal');
    expect(visible(root)).toEqual(['#creditcard']);
  });

  it('follows a hash change, e.g. back/forward', () => {
    const root = render();
    initTabs(root, '#paypal');
    history.replaceState(null, '', '/donate/#creditcard');
    hashChanged();
    expect(visible(root)).toEqual(['#creditcard']);
    expect(active(root)).toEqual(['#creditcard']);
  });

  it('shows the default tab and keeps the hash when it names something else', () => {
    history.replaceState(null, '', '/donate/#faq-devices');
    const root = render();
    initTabs(root, '#paypal');
    expect(location.hash).toBe('#faq-devices');
    expect(visible(root)).toEqual(['#paypal']);
  });

  it('keeps the active tab when the hash changes to something else', () => {
    history.replaceState(null, '', '/donate/#creditcard');
    const root = render();
    initTabs(root, '#paypal');
    history.replaceState(null, '', '/donate/#faq-devices');
    hashChanged();
    expect(visible(root)).toEqual(['#creditcard']);
  });

  it('keeps the active tab when it is selected again', () => {
    const root = render();
    initTabs(root, '#paypal');
    root.querySelector<HTMLElement>('[data-tab-button="#paypal"]')!.click();
    hashChanged();
    expect(location.hash).toBe('#paypal');
    expect(visible(root)).toEqual(['#paypal']);
  });
});
