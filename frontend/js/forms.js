// Формы: проверка полей, ошибки рядом с полем, формы контактов, входа и регистрации

import { api } from './api.js';
import { appState } from './state.js';
import { showToast } from './ui.js';
import { byId, setStatus } from './utils.js';

// Формы: проверка полей и ошибки рядом с полем

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const emailRule = value => {
  if (!value.trim()) return 'Введите адрес почты.';
  return EMAIL_PATTERN.test(value.trim()) ? '' : 'Проверьте адрес: он должен выглядеть как name@example.com.';
};
export const nameRule = value => value.trim().length < 2 ? 'Введите имя — не короче двух символов.' : '';

const contactRules = {
  name: nameRule,
  email: emailRule,
  message: value => value.trim().length < 10 ? 'Сообщение слишком короткое — напишите хотя бы 10 символов.' : ''
};
const loginRules = {
  email: emailRule,
  password: value => value ? '' : 'Введите пароль.'
};
const registerRules = {
  name: nameRule,
  email: emailRule,
  password: value => value.length < 8 ? 'Пароль — не короче 8 символов.' : ''
};

export function showFieldError(input, message) {
  input.closest('.field').querySelector('.field-error').textContent = message;
  input.setAttribute('aria-invalid', message !== '');
}

// rules: { имяПоля: функцияПроверки }, onValid(values): отправка данных после успешной проверки
export function setupForm(form, rules, onValid) {
  const status = form.querySelector('.form-status');
  const names = Object.keys(rules);

  function check(name) {
    const input = form.elements[name];
    const message = rules[name](input.value);
    showFieldError(input, message);
    return message === '';
  }

  names.forEach(name => {
    const input = form.elements[name];
    input.addEventListener('blur', () => check(name));
    input.addEventListener('input', () => {
      if (input.getAttribute('aria-invalid') === 'true') check(name);
    });
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    setStatus(status, '');
    const invalid = names.filter(name => !check(name));
    if (invalid.length) {
      form.elements[invalid[0]].focus();
      return;
    }

    const values = Object.fromEntries(new FormData(form));
    try {
      await onValid(values);
    } catch (error) {
      const fieldNames = Object.keys(error.fields || {}).filter(name => form.elements[name] && form.elements[name].closest('.field'));
      fieldNames.forEach(name => showFieldError(form.elements[name], error.fields[name]));
      if (fieldNames.length) form.elements[fieldNames[0]].focus();
      else setStatus(status, error.message, true);
    }
  });

  return status;
}

export function initContactForm() {
  const form = byId('contact-form');
  if (appState.user) {
    form.elements.name.value = appState.user.name;
    form.elements.email.value = appState.user.email;
  }
  setupForm(form, contactRules, async values => {
    await api('/contact', { method: 'POST', body: values });
    form.elements.message.value = '';
    showToast('Сообщение отправлено. Спасибо!');
  });
}

export function initAuthForms() {
  if (appState.user) {
    location.replace('cabinet.html');
    return;
  }
  const toCabinet = () => { location.href = 'cabinet.html'; };
  setupForm(byId('login-form'), loginRules, async values => {
    await api('/auth/login', { method: 'POST', body: values });
    toCabinet();
  });
  setupForm(byId('register-form'), registerRules, async values => {
    await api('/auth/register', { method: 'POST', body: values });
    toCabinet();
  });
}
