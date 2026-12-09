const SIDES = ['first', 'second'] as const;
type Side = (typeof SIDES)[number];

const root = document.querySelector<HTMLElement>('[data-comparison]')!;
const picker = root.querySelector<HTMLElement>('[data-comparison-picker]')!;
const table = root.querySelector<HTMLElement>('[data-comparison-table]')!;
const other = (side: Side): Side => (side === 'first' ? 'second' : 'first');

/** Shows each side's chosen plan in every cell of that side, and offers the plans the other side has not taken. */
function showPlans() {
  for (const side of SIDES) {
    const plan = root.dataset[side];
    for (const element of root.querySelectorAll<HTMLElement>(`[data-side="${side}"]`)) {
      element.dataset.planActive = plan;
      element.querySelectorAll<HTMLElement>('[data-plan]').forEach((cell) => (cell.hidden = cell.dataset.plan !== plan));
      element.querySelectorAll<HTMLButtonElement>('[data-option]').forEach((option) => {
        option.setAttribute('aria-checked', String(option.dataset.option === plan));
        option.disabled = option.dataset.option === root.dataset[other(side)];
      });
    }
  }
}

function initMenu(side: Side, menu: HTMLElement) {
  const trigger = menu.querySelector<HTMLElement>('[data-picker-trigger]')!;
  const list = menu.querySelector<HTMLElement>('[data-picker-options]')!;
  const enabledOptions = () => [...list.querySelectorAll<HTMLButtonElement>('[data-option]')].filter((option) => !option.disabled);

  const setOpen = (open: boolean) => {
    list.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    if (open) {
      list.scrollIntoView({ block: 'nearest' });
    }
  };
  const openAt = (pick: (options: HTMLButtonElement[]) => HTMLButtonElement | undefined) => {
    setOpen(true);
    pick(enabledOptions())?.focus();
  };
  const moveFocus = (step: number) => {
    const options = enabledOptions();
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    options[(index + step + options.length) % options.length]?.focus();
  };

  trigger.addEventListener('click', () => {
    if (list.hidden) {
      openAt((options) => options[0]);
    } else {
      setOpen(false);
    }
  });
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openAt((options) => (event.key === 'ArrowDown' ? options[0] : options.at(-1)));
    }
  });
  list.addEventListener('keydown', (event) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => moveFocus(1),
      ArrowUp: () => moveFocus(-1),
      Home: () => enabledOptions()[0]?.focus(),
      End: () => enabledOptions().at(-1)?.focus(),
    };
    if (keys[event.key]) {
      event.preventDefault();
      keys[event.key]();
    }
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.focus();
    }
  });
  menu.addEventListener('focusout', (event) => {
    if (!menu.contains(event.relatedTarget as Node)) {
      setOpen(false);
    }
  });
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target as Node)) {
      setOpen(false);
    }
  });
  window.addEventListener('resize', () => setOpen(false));
  list.querySelectorAll<HTMLButtonElement>('[data-option]').forEach((option) =>
    option.addEventListener('click', () => {
      root.dataset[side] = option.dataset.option;
      showPlans();
      setOpen(false);
      trigger.focus();
    }),
  );
}

for (const side of SIDES) {
  initMenu(side, root.querySelector<HTMLElement>(`[data-side="${side}"] [data-picker-menu]`)!);
}
showPlans();
// with the picker working, the full table serves wide containers only
picker.hidden = false;
table.classList.add('@max-[72rem]:hidden');
