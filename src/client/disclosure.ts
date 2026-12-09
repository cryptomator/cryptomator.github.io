// A toggle marked `data-disclosure` shows and hides the elements its `aria-controls` names. It serves where
// <details> cannot: table rows, and links that sit side by side above separate panels. The icon swap is CSS,
// keyed to `aria-expanded`.
for (const toggle of document.querySelectorAll<HTMLElement>('[data-disclosure]')) {
  const flip = (event: Event) => {
    event.preventDefault();
    const expanded = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(expanded));
    for (const id of (toggle.getAttribute('aria-controls') ?? '').split(/\s+/).filter(Boolean)) {
      document.getElementById(id)?.toggleAttribute('hidden', !expanded);
    }
  };
  toggle.addEventListener('click', flip);
  // the toggles are links with role="button", which promises activation by Space as well as Enter
  toggle.addEventListener('keydown', (event) => {
    if (event.key === ' ' && !event.repeat) {
      flip(event);
    }
  });
}
