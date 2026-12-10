import { reactive, type Ref } from 'vue';
import { get, postForm } from '@/client/api';
import { formValid as isFormValid } from '@/islands/shared/form-validity';

export function useHubManaged(apiBaseUrl: string, lang: string, form: Readonly<Ref<HTMLFormElement | null>>) {
  const requestUrl = `${apiBaseUrl}/managed/request`;
  const validateUrl = `${apiBaseUrl}/managed/validate`;

  const feedback = reactive({ currentStep: 0, success: false, inProgress: false, errorMessage: '' });
  const submitData = reactive({
    captcha: null as string | null,
    email: '',
    subdomain: '',
    quantity: null as number | null,
    phone: null as string | null,
    message: null as string | null,
    acceptNewsletter: false,
    language: lang,
  });

  function formValid() {
    return isFormValid(form.value, (message) => (feedback.errorMessage = message));
  }

  function validate(query: Record<string, string | number | null>, invalidMessage: string, failedMessage: string, onValid?: (response: unknown) => void) {
    if (!formValid()) {
      return;
    }
    feedback.inProgress = true;
    feedback.errorMessage = '';
    get(validateUrl, query).then(
      (response) => {
        onValid?.(response);
        feedback.currentStep++;
        feedback.inProgress = false;
        feedback.errorMessage = '';
      },
      (error) => {
        feedback.inProgress = false;
        feedback.errorMessage = error.status === 400 ? invalidMessage : failedMessage;
      },
    );
  }

  function validateEmail() {
    validate({ email: submitData.email }, 'Please enter a valid email address.', 'Validating email failed.', (response) => {
      const { isCompanyEmail, domainWithoutSuffix } = response as { isCompanyEmail?: boolean; domainWithoutSuffix?: string };
      submitData.subdomain = isCompanyEmail && domainWithoutSuffix ? domainWithoutSuffix : '';
    });
  }

  function validateSubdomain() {
    validate({ subdomain: submitData.subdomain }, 'This subdomain is invalid or already taken.', 'Validating subdomain failed.');
  }

  function validateQuantity() {
    validate({ quantity: submitData.quantity }, 'Please choose a valid number of seats.', 'Validating quantity failed.');
  }

  function request() {
    if (!formValid()) {
      return;
    }
    feedback.success = false;
    feedback.inProgress = true;
    feedback.errorMessage = '';
    postForm(requestUrl, { ...submitData }).then(
      () => {
        feedback.success = true;
        feedback.inProgress = false;
        feedback.errorMessage = '';
        window.scrollTo(0, 0);
      },
      (error) => {
        feedback.success = false;
        feedback.inProgress = false;
        feedback.errorMessage =
          error.status === 400 ? 'Your request could not be processed. Please check your details and try again.' : 'Requesting Hub Managed failed.';
      },
    );
  }

  return { feedback, submitData, validateEmail, validateSubdomain, validateQuantity, request };
}
