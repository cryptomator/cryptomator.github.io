import { loadPaddleBilling } from './paddle';

const root = document.querySelector<HTMLElement>('[data-paddle-checkout]')!;
const { lang = 'en', paddleToken = '', paddleSandbox } = root.dataset;
const button = root.querySelector<HTMLButtonElement>('[data-checkout-button]')!;
const error = root.querySelector<HTMLElement>('[data-checkout-error]')!;
const transactionId = new URLSearchParams(location.search).get('_ptxn');

function setInProgress(inProgress: boolean) {
  button.disabled = inProgress;
  root.querySelector('[data-icon-idle]')!.toggleAttribute('hidden', inProgress);
  root.querySelector('[data-icon-busy]')!.toggleAttribute('hidden', !inProgress);
}

function showError(message: string) {
  error.textContent = message;
  error.classList.toggle('hidden', !message);
}

// loaded on each attempt, so a click after a failed load fetches Paddle again
const paddle = () =>
  loadPaddleBilling({
    token: paddleToken,
    sandbox: paddleSandbox === 'true',
    eventCallback: (event) => {
      if (event.name === 'checkout.completed') {
        showError('');
        setInProgress(false);
        root.querySelector<HTMLElement>('[data-checkout-form]')!.hidden = true;
        root.querySelector<HTMLElement>('[data-checkout-success]')!.hidden = false;
      } else if (event.name === 'checkout.closed') {
        setInProgress(false);
      }
    },
  });

function checkout() {
  if (transactionId == null) {
    setInProgress(false);
    showError('Transaction ID is missing.');
    return;
  }
  setInProgress(true);
  showError('');
  paddle().then(
    (paddle) => paddle.Checkout.open({ settings: { locale: lang }, transactionId }),
    () => {
      setInProgress(false);
      showError('Loading Paddle failed. Please try again later.');
    },
  );
}

button.addEventListener('click', checkout);
checkout();
