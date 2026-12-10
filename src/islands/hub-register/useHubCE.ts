import { reactive, type Ref } from 'vue';
import { get, postForm, postJson } from '@/client/api';
import { subscribeToNewsletter } from '@/client/newsletter';
import { formValid as isFormValid } from '@/islands/shared/form-validity';

/** The Hub's return URL with the billing session, from which the Hub collects its license itself. */
export function returnToHubUrl(returnUrl: string | null, session: string | null): string | null {
  if (!returnUrl || !session) {
    return null;
  }
  try {
    const url = new URL(returnUrl);
    url.searchParams.set('session', session);
    return url.href;
  } catch {
    return null;
  }
}

export function useHubCE(apiBaseUrl: string, form: Readonly<Ref<HTMLFormElement | null>>) {
  const billingSessionUrl = `${apiBaseUrl}/billing/session`;
  const registerUrl = `${apiBaseUrl}/billing/hub-ce/register`;

  const feedback = reactive({
    currentStep: 0,
    success: false,
    inProgress: false,
    errorMessage: '',
    emailSent: false,
    sessionVerified: false,
    registered: false,
  });
  const submitData = reactive({
    captcha: null as string | null,
    hubId: null as string | null,
    returnUrl: null as string | null,
    session: null as string | null,
    email: '',
    acceptNewsletter: false,
  });

  function onRequestFailed(error: string) {
    feedback.inProgress = false;
    feedback.errorMessage = error;
  }

  function formValid() {
    return isFormValid(form.value, (message) => (feedback.errorMessage = message));
  }

  function start(searchParams: URLSearchParams) {
    submitData.hubId = searchParams.get('hub_id');
    submitData.returnUrl = searchParams.get('return_url');
    submitData.session = searchParams.get('session');
    // returned from the confirmation link: resolve the session and finish on the last step
    if (submitData.session) {
      feedback.currentStep = 2;
      feedback.success = true;
      loadBillingSession();
    }
  }

  function submit() {
    if (feedback.currentStep === 0) {
      validateEmail();
    } else if (feedback.currentStep === 1) {
      sendConfirmationEmail();
    }
  }

  function validateEmail() {
    if (formValid()) {
      feedback.currentStep++;
      feedback.inProgress = false;
      feedback.errorMessage = '';
    }
  }

  function sendConfirmationEmail() {
    if (!formValid()) {
      return;
    }
    feedback.success = false;
    feedback.inProgress = true;
    feedback.errorMessage = '';
    postJson(billingSessionUrl, {
      hubId: submitData.hubId,
      returnUrl: submitData.returnUrl,
      tokenTransfer: 'session', // Community Edition always delivers the license via the billing session
      verificationLinkTarget: 'registerhubce',
      email: submitData.email,
      captcha: submitData.captcha,
    }).then(
      () => {
        feedback.emailSent = true;
        feedback.inProgress = false;
        feedback.errorMessage = '';
        if (submitData.acceptNewsletter) {
          subscribeToNewsletter({ apiBaseUrl, email: submitData.email, listId: 7 }).catch(() => undefined); // FIXME move to backend
        }
      },
      (error) => onRequestFailed(error.message || 'Sending confirmation email failed.'),
    );
  }

  function loadBillingSession() {
    feedback.inProgress = true;
    feedback.errorMessage = '';
    get<{ hubId: string; email: string; returnUrl: string; tokenTransfer: string }>(`${billingSessionUrl}/${encodeURIComponent(submitData.session!)}`).then(
      (session) => {
        if (session.tokenTransfer !== 'session') {
          onRequestFailed(`Unsupported token transfer method: ${session.tokenTransfer}`);
          return;
        }
        // The session is verified; restore its context for the return to the Hub, which collects the license itself.
        submitData.hubId = session.hubId;
        submitData.email = session.email;
        submitData.returnUrl = session.returnUrl;
        feedback.sessionVerified = true;
        feedback.inProgress = false;
        feedback.errorMessage = '';
      },
      (error) => onRequestFailed(error.message || 'Loading billing session failed.'),
    );
  }

  function registerHubCE() {
    feedback.inProgress = true;
    feedback.errorMessage = '';
    postForm(registerUrl, { session: submitData.session, captcha: submitData.captcha }).then(
      () => {
        feedback.registered = true;
        feedback.inProgress = false;
        feedback.errorMessage = '';
      },
      (error) => onRequestFailed(error.message || 'Registering your Hub failed.'),
    );
  }

  return { feedback, submitData, start, submit, registerHubCE };
}
