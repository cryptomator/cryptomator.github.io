/**
 * Hash tabs: the URL hash names the tab, so a tab deep-links and follows back/forward. A button marked
 * `data-tab-button="#x"` selects the panel marked `data-tab="#x"`; the selected button carries
 * `data-active`. `selectTab` maps the current hash to the tab to show, which supplies the default.
 */
export function initTabs(root: ParentNode, selectTab: (hash: string) => string): void {
  const show = () => {
    const active = selectTab(location.hash);
    for (const panel of root.querySelectorAll<HTMLElement>('[data-tab]')) {
      panel.hidden = panel.dataset.tab !== active;
    }
    for (const button of root.querySelectorAll<HTMLElement>('[data-tab-button]')) {
      button.toggleAttribute('data-active', button.dataset.tabButton === active);
    }
  };
  for (const button of root.querySelectorAll<HTMLElement>('[data-tab-button]')) {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      location.hash = button.dataset.tabButton!;
    });
  }
  window.addEventListener('hashchange', show);
  const initial = selectTab(location.hash);
  if (location.hash !== initial) {
    location.hash = initial;
  }
  show();
}
