import { reactive, type Ref } from 'vue';
import { postJson } from '@/client/api';
import { formValid } from '@/islands/shared/form-validity';

/** A form posted as JSON to one api endpoint, showing success in place of the form. */
export function useApiForm<T extends object>(form: Readonly<Ref<HTMLFormElement | null>>, url: string, submitData: T) {
  const feedback = reactive({ success: false, inProgress: false, errorMessage: '' });

  function request() {
    if (!formValid(form.value, (message) => (feedback.errorMessage = message))) {
      return;
    }
    feedback.success = false;
    feedback.inProgress = true;
    feedback.errorMessage = '';
    postJson(url, submitData).then(
      () => {
        feedback.success = true;
        feedback.inProgress = false;
        feedback.errorMessage = '';
        window.scrollTo(0, 0);
      },
      (error) => {
        feedback.success = false;
        feedback.inProgress = false;
        feedback.errorMessage = error.message || 'Request failed.';
      },
    );
  }

  return { feedback, request };
}
