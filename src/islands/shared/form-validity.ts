/** Marks every field of the form, so the invalid ones show it, and reports the required-fields message. */
export function showInvalidFields(form: HTMLFormElement | null | undefined, report: (message: string) => void) {
  form?.querySelectorAll('input, select, textarea, button').forEach((element) => element.classList.add('show-invalid'));
  report('Please fill in all required fields.');
}

/** Whether the form is valid; an invalid one shows its invalid fields and reports the required-fields message. */
export function formValid(form: HTMLFormElement | null | undefined, report: (message: string) => void): boolean {
  if (form?.checkValidity()) {
    return true;
  }
  showInvalidFields(form, report);
  return false;
}

/** A blur handler: a field shows whether it is invalid once the visitor has left it. */
export function markInvalid(event: Event) {
  (event.target as HTMLElement).classList.add('show-invalid');
}
