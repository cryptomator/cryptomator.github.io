import { initTabs } from './tabs';

// A `data-tabs` root names its default tab.
for (const root of document.querySelectorAll<HTMLElement>('[data-tabs]')) {
  initTabs(root, root.dataset.tabs!);
}
