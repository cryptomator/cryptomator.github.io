if (location.hash === '#donate') {
  location.replace('/donate/');
}

const SLIDE_MS = 300;
const swing = (progress: number) => 0.5 - Math.cos(progress * Math.PI) / 2;

/** The item's content width, which the slide moves it by. */
function contentWidth(item: HTMLElement) {
  const style = getComputedStyle(item);
  return item.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}

function slideMarginLeft(item: HTMLElement, from: number, to: number, done?: () => void) {
  const start = performance.now();
  const step = (now: number) => {
    const progress = Math.min(1, (now - start) / SLIDE_MS);
    item.style.marginLeft = `${from + (to - from) * swing(progress)}px`;
    if (progress < 1) {
      requestAnimationFrame(step);
    } else {
      done?.();
    }
  };
  requestAnimationFrame(step);
}

const carousel = document.getElementById('testimonial-carousel');
const list = carousel?.querySelector('ul');
if (carousel && list) {
  carousel.querySelector('.next-button')!.addEventListener('click', () => {
    const first = list.firstElementChild as HTMLElement;
    slideMarginLeft(first, 0, -contentWidth(first), () => {
      first.style.marginLeft = '0px';
      list.append(first);
    });
  });
  carousel.querySelector('.prev-button')!.addEventListener('click', () => {
    const last = list.lastElementChild as HTMLElement;
    const width = contentWidth(last);
    last.style.marginLeft = `${-width}px`;
    list.prepend(last);
    slideMarginLeft(last, -width, 0);
  });
}
