import { get } from './api';
import { formatNumber, formatWebinarWhen } from './format';

const { lang = 'en', apiBaseUrl = '', webinarId, webinarUpcoming = '', webinarLive = '' } = document.body.dataset;

function tagOutboundLinks() {
  for (const link of document.querySelectorAll('a')) {
    if (link.host !== location.host && !link.hasAttribute('data-umami-event')) {
      link.setAttribute('data-umami-event', 'outbound-link-click');
      const href = link.getAttribute('href');
      if (href !== null) {
        link.setAttribute('data-umami-event-url', href);
      }
    }
  }
}

function removeUtmParams() {
  const url = new URL(location.href);
  const utmParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].filter((param) => url.searchParams.has(param));
  if (utmParams.length) {
    utmParams.forEach((param) => url.searchParams.delete(param));
    const query = url.searchParams.toString();
    history.replaceState({}, document.title, url.pathname + (query ? `?${query}` : '') + url.hash);
  }
}

/** A dropdown opens on hover and on click; a click while the hover holds it open leaves it open. */
function initDropdowns() {
  for (const dropdown of document.querySelectorAll<HTMLElement>('[data-dropdown]')) {
    const toggle = dropdown.querySelector<HTMLElement>('[data-dropdown-toggle]')!;
    const menu = dropdown.querySelector<HTMLElement>('[data-dropdown-menu]')!;
    let openedByHover = false;
    const setOpen = (open: boolean) => {
      menu.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    };
    dropdown.addEventListener('mouseenter', () => {
      setOpen(true);
      openedByHover = true;
    });
    dropdown.addEventListener('mouseleave', () => {
      setOpen(false);
      openedByHover = false;
    });
    toggle.addEventListener('click', () => {
      if (!openedByHover) {
        setOpen(!!menu.hidden);
      }
    });
    document.addEventListener('click', (event) => {
      if (!dropdown.contains(event.target as Node)) {
        setOpen(false);
      }
    });
  }
}

function initMobileNav() {
  const toggle = document.querySelector<HTMLElement>('[data-nav-toggle]');
  const panel = document.getElementById('mobile-nav');
  if (!toggle || !panel) {
    return;
  }
  toggle.addEventListener('click', () => {
    const open = !!panel.hidden;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('overflow-hidden', open);
  });
}

function keepSearchOnLanguageLinks() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-keep-search]')) {
    link.href = link.getAttribute('href') + location.search;
  }
}

/** Opens the FAQ entry the hash names; the browser only scrolls to a closed `<details>`. */
function openLinkedFaq() {
  const linked = document.getElementById(location.hash.slice(1));
  if (linked instanceof HTMLDetailsElement) {
    linked.open = true;
    // The tab script may have shown or hidden panels above the entry since the browser scrolled.
    linked.scrollIntoView();
  }
}

function fillGlobalData() {
  const fill = (key: string, count: number) => {
    for (const element of document.querySelectorAll(`[data-global="${key}"]`)) {
      element.textContent = formatNumber(count, lang);
    }
  };
  get<{ stargazers_count: number }>(`${apiBaseUrl}/connect/social/github`).then(
    (data) => fill('githubStargazers', data.stargazers_count),
    () => console.error('Error fetching repository data.'),
  );
  get<{ followers_count: number }>(`${apiBaseUrl}/connect/social/mastodon`).then(
    (data) => fill('mastodonFollowers', data.followers_count),
    () => console.error('Error fetching Mastodon data.'),
  );
}

type WebinarState = 'none' | 'upcoming' | 'live';

/** Shows the webinar strip's state; without a webinar the strip collapses and the page padding drops the strip's share. */
function showWebinarState(state: WebinarState, label = '') {
  for (const strip of document.querySelectorAll<HTMLElement>('[data-webinar-strip]')) {
    strip.hidden = state === 'none';
    strip.classList.toggle('nav-promo-strip-collapsed', state === 'none');
    for (const part of strip.querySelectorAll<HTMLElement>('[data-webinar-state]')) {
      part.hidden = part.dataset.webinarState !== state;
    }
    for (const labelElement of strip.querySelectorAll('[data-webinar-label]')) {
      labelElement.textContent = label;
    }
  }
  if (state === 'none') {
    for (const element of document.querySelectorAll<HTMLElement>('[data-banner-padding-collapsed]')) {
      element.classList.remove(...(element.dataset.bannerPaddingExpanded ?? '').split(' ').filter(Boolean));
      element.classList.add(...(element.dataset.bannerPaddingCollapsed ?? '').split(' ').filter(Boolean));
    }
  }
}

function loadWebinarBanner(id: string) {
  get<{ status: string; name: string; dateStart?: string; dateEnd?: string }>(`${apiBaseUrl}/connect/contact/webinar/${id}`).then(
    (webinar) => {
      if (webinar.status !== 'Planned' || !webinar.dateStart) {
        showWebinarState('none');
        return;
      }
      const start = new Date(webinar.dateStart.replace(' ', 'T') + 'Z');
      const end = webinar.dateEnd ? new Date(webinar.dateEnd.replace(' ', 'T') + 'Z') : null;
      const now = new Date();
      if (end && now >= end) {
        showWebinarState('none');
      } else if (now >= start) {
        showWebinarState('live', webinarLive.replace('%NAME%', webinar.name));
      } else {
        showWebinarState('upcoming', webinarUpcoming.replace('%NAME%', webinar.name).replace('%WHEN%', formatWebinarWhen(start, lang)));
      }
    },
    (error) => console.error('Fetching webinar banner data failed:', error.message),
  );
}

tagOutboundLinks();
removeUtmParams();
initDropdowns();
initMobileNav();
keepSearchOnLanguageLinks();
openLinkedFaq();
window.addEventListener('hashchange', openLinkedFaq);
fillGlobalData();
if (webinarId) {
  loadWebinarBanner(webinarId);
}
