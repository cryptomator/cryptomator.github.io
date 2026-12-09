import { describe, expect, it } from 'vitest';
import { formValid } from './form-validity';

function form(email: string) {
  const form = document.createElement('form');
  form.innerHTML = '<input type="email" required><button type="submit">Send</button>';
  form.querySelector('input')!.value = email;
  return form;
}

describe('formValid', () => {
  it('reports a form missing a required field and marks its fields', () => {
    const messages: string[] = [];
    const invalid = form('');
    expect(formValid(invalid, (message) => messages.push(message))).toBe(false);
    expect(messages).toEqual(['Please fill in all required fields.']);
    expect([...invalid.querySelectorAll('input, button')].every((field) => field.classList.contains('show-invalid'))).toBe(true);
  });

  it('passes a complete form without a message or marks', () => {
    const messages: string[] = [];
    const valid = form('a@b.c');
    expect(formValid(valid, (message) => messages.push(message))).toBe(true);
    expect(messages).toEqual([]);
    expect(valid.querySelector('.show-invalid')).toBeNull();
  });
});
