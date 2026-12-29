/**
 * Hash tabs: the URL hash names the tab, so a tab deep-links and follows back/forward. A button marked
 * `data-tab-button="#x"` selects the panel marked `data-tab="#x"`; the selected button carries
 * `data-active`. Without a hash, `defaultTab` is shown and written to the URL. A hash that names no tab,
 * such as a FAQ entry's, stays in the URL and keeps the shown tab, which is `defaultTab` on load.
 */
export function initTabs(root: ParentNode, defaultTab: string): void {
  const buttons = [...root.querySelectorAll<HTMLElement>('[data-tab-button]')];
  const isTab = (hash: string) => buttons.some((button) => button.dataset.tabButton === hash);
  const show = (active: string) => {
    for (const panel of root.querySelectorAll<HTMLElement>('[data-tab]')) {
      panel.hidden = panel.dataset.tab !== active;
    }
    for (const button of buttons) {
      button.toggleAttribute('data-active', button.dataset.tabButton === active);
    }
  };
  for (const button of buttons) {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      location.hash = button.dataset.tabButton!;
    });
  }
  window.addEventListener('hashchange', () => {
    const linked = location.hash || defaultTab;
    if (isTab(linked)) {
      show(linked);
    }
  });
  if (!location.hash) {
    location.hash = defaultTab;
  }
  show(isTab(location.hash) ? location.hash : defaultTab);
}
