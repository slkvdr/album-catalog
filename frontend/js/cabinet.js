// Личный кабинет

import { api } from './api.js';
import { nameRule, setupForm } from './forms.js';
import { appState } from './state.js';
import { showToast } from './ui.js';
import { byId, el, formatRating, setStatus } from './utils.js';

// Кабинет 

const currentPasswordRule = value => value ? '' : 'Введите текущий пароль.';
const newPasswordRule = value => value.length < 8 ? 'Пароль — не короче 8 символов.' : '';

function fillAccount() {
  byId('avatar').textContent = appState.user.name.charAt(0).toUpperCase();
  byId('user-name').textContent = appState.user.name;
  byId('user-email').textContent = appState.user.email;
  const since = new Date(appState.user.created_at.replace(' ', 'T') + 'Z')
    .toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  byId('user-since').textContent = 'На сайте с ' + since;
}

// Публичная полка: ссылка включается, обновляется и отключается здесь
function initShelfSettings() {
  const stateNode = byId('shelf-state');
  const linkBox = byId('shelf-link-box');
  const urlInput = byId('shelf-url');
  const openButton = byId('shelf-open');
  const renewButton = byId('shelf-renew');
  const closeButton = byId('shelf-close');

  function show(shelf) {
    const enabled = Boolean(shelf.enabled);
    linkBox.hidden = !enabled;
    renewButton.hidden = !enabled;
    closeButton.hidden = !enabled;
    openButton.hidden = enabled;
    setStatus(stateNode, enabled ? 'Полка открыта по ссылке.' : 'Полка закрыта: её никто не увидит.');
    if (enabled) urlInput.value = new URL('shelf.html?t=' + encodeURIComponent(shelf.token), location.href).href;
  }

  async function run(method, message) {
    try {
      show(await api('/me/shelf', { method }));
      if (message) showToast(message);
    } catch (error) {
      setStatus(stateNode, error.message, true);
    }
  }

  openButton.addEventListener('click', () => run('POST', 'Полка открыта'));
  renewButton.addEventListener('click', () => run('POST', 'Выпущена новая ссылка, старая больше не работает'));
  closeButton.addEventListener('click', () => run('DELETE', 'Полка закрыта'));
  byId('shelf-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(urlInput.value);
    } catch (error) {
      urlInput.select();  // буфер недоступен: ссылка выделена, остаётся нажать Ctrl+C
      showToast('Ссылка выделена, скопируйте её');
      return;
    }
    showToast('Ссылка скопирована');
  });

  api('/me/shelf').then(show).catch(error => setStatus(stateNode, error.message, true));
}

export async function initCabinet() {
  if (!appState.user) {
    byId('cabinet-guest').hidden = false;
    return;
  }
  byId('cabinet').hidden = false;
  fillAccount();

  const errorNode = byId('cabinet-error');
  byId('logout-button').addEventListener('click', async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
      location.href = 'index.html';
    } catch (error) {
      setStatus(errorNode, error.message, true);
    }
  });

  initShelfSettings();

  const profileForm = byId('profile-form');
  profileForm.elements.name.value = appState.user.name;
  setupForm(profileForm, { name: nameRule }, async values => {
    appState.user = await api('/me', { method: 'PUT', body: values });
    fillAccount();
    showToast('Профиль обновлён');
  });

  const passwordForm = byId('password-form');
  setupForm(passwordForm, { current_password: currentPasswordRule, new_password: newPasswordRule }, async values => {
    await api('/me/password', { method: 'POST', body: values });
    passwordForm.reset();
    showToast('Пароль изменён');
  });

  try {
    const stats = await api('/stats');
    const cards = [
      [stats.total, 'альбомов в списке'],
      [stats.listened, 'прослушано'],
      [stats.average_rating === null ? '—' : formatRating(stats.average_rating), 'средняя оценка'],
      [stats.favorite_genre || '—', 'любимый жанр']
    ];
    byId('stat-cards').replaceChildren(...cards.map(([value, name]) =>
      el('li', {},
        el('p', { class: typeof value === 'string' && value.length > 3 ? 'stat-value stat-text' : 'stat-value', text: String(value) }),
        el('p', { class: 'stat-name', text: name }))));
  } catch (error) {
    setStatus(errorNode, error.message, true);
  }
}
