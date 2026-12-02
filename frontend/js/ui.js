// Общие элементы интерфейса: тема, меню, карточки, вкладки, уведомления, заметки, показ пароля

import { isInList, saveEntry } from './api.js';
import { appState } from './state.js';
import { albumDetails, byId, el, formatRating, setStatus } from './utils.js';

export function initTheme() {
  const button = byId('theme-toggle');
  function apply(theme) {
    document.documentElement.dataset.theme = theme;
    button.textContent = theme === 'dark' ? '☀' : '☾';
    button.setAttribute('aria-label', theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  }
  apply(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  button.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(next);
    try {
      localStorage.setItem('loop-theme', next);
    } catch (error) {
      // выбор не сохранится, но тема переключится
    }
  });
}

export function updateAuthLink() {
  if (!appState.user) return;
  const authLink = byId('auth-link');
  for (const link of [authLink, byId('footer-auth')]) {
    link.textContent = 'Кабинет';
    link.setAttribute('href', 'cabinet.html');
  }
  if (location.pathname.endsWith('cabinet.html')) authLink.setAttribute('aria-current', 'page');
  else authLink.removeAttribute('aria-current');

  if (appState.user.is_admin) {
    const adminLink = el('a', { href: 'admin.html', text: 'Управление' });
    if (location.pathname.endsWith('admin.html')) adminLink.setAttribute('aria-current', 'page');
    authLink.closest('li').before(el('li', {}, adminLink));
  }
}

function createCard(album) {
  const link = el('a', { href: 'album.html?id=' + album.id },
    el('img', {
      src: album.cover,
      alt: `Обложка альбома «${album.title}», ${album.artist}`,
      width: 400, height: 400, loading: 'lazy'
    }),
    el('span', { class: 'card-rating' },
      el('span', { class: 'visually-hidden', text: 'Оценка ' }),
      el('span', { 'aria-hidden': 'true', text: '★ ' }),
      formatRating(album.rating)),
    el('h3', { text: album.title })
  );
  if (isInList(album.id)) {
    link.append(el('span', { class: 'card-badge' },
      el('span', { class: 'visually-hidden', text: 'В вашем списке' })));
  }
  return el('li', {}, el('article', { class: 'card' }, link, el('p', { text: albumDetails(album) })));
}

export function renderCards(container, albums) {
  container.replaceChildren(...albums.map(album => createCard(album)));
}

// Вкладки (вход и регистрация, настройки кабинета)

export function initTabs() {
  for (const list of document.querySelectorAll('[role="tablist"]')) {
    const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
    const select = (tab, focus = false) => {
      tabs.forEach(item => {
        const active = item === tab;
        item.setAttribute('aria-selected', active);
        item.tabIndex = active ? 0 : -1;
        byId(item.getAttribute('aria-controls')).hidden = !active;
      });
      if (focus) tab.focus();
    };
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', event => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        select(tabs[(index + step + tabs.length) % tabs.length], true);
      });
    });
    // login.html#register сразу открывает регистрацию
    const wanted = tabs.find(tab => tab.dataset.hash && tab.dataset.hash === location.hash.slice(1));
    if (wanted) select(wanted);
  }
}

// Уведомления, автосохранение заметок, показ пароля

let toastTimer = 0;

export function initToast() {
  document.body.append(el('div', { id: 'toast', class: 'toast', role: 'status' }));
}

// Короткое сообщение внизу экрана; action: { label, run } добавляет кнопку, например «Отменить»
export function showToast(text, action) {
  const box = byId('toast');
  const nodes = [el('span', { text })];
  if (action) {
    const button = el('button', { type: 'button', class: 'toast-action', text: action.label });
    button.addEventListener('click', async () => {
      box.classList.remove('is-visible');
      try {
        await action.run();
      } catch (error) {
        showToast(error.message);
      }
    });
    nodes.push(button);
  }
  box.replaceChildren(...nodes);
  box.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('is-visible'), action ? 6000 : 3500);
}

// Заметка сохраняется сама: через секунду после последнего ввода и при уходе из поля
export function setupNote({ field, status, clearButton, albumId, note }) {
  let saved = note;
  let timer = 0;
  field.value = note;
  const sync = () => { clearButton.hidden = !field.value.trim(); };

  async function save() {
    clearTimeout(timer);
    const value = field.value.trim();
    if (value === saved) return;
    setStatus(status, 'Сохраняем…');
    try {
      await saveEntry(albumId, { note: value });
      saved = value;
      setStatus(status, 'Сохранено');
    } catch (error) {
      setStatus(status, error.message, true);
    }
  }

  field.addEventListener('input', () => {
    sync();
    setStatus(status, '');
    clearTimeout(timer);
    timer = setTimeout(save, 1000);
  });
  field.addEventListener('blur', save);
  clearButton.addEventListener('click', async () => {
    const previous = field.value;
    field.value = '';
    sync();
    await save();
    if (status.classList.contains('is-error')) return;
    showToast('Заметка удалена', {
      label: 'Отменить',
      run: async () => {
        field.value = previous;
        sync();
        await save();
      }
    });
  });
  sync();
}

const ICON_EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICON_EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M6.5 6.5A16.6 16.6 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 4.5-1.1M10 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

// У каждого поля пароля появляется кнопка «показать»
export function initPasswordToggles() {
  for (const input of document.querySelectorAll('input[type="password"]')) {
    const wrap = el('div', { class: 'password-wrap' });
    const button = el('button', { type: 'button', class: 'password-toggle', 'aria-label': 'Показать пароль', 'aria-pressed': 'false' });
    button.innerHTML = ICON_EYE;
    input.replaceWith(wrap);
    wrap.append(input, button);
    button.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.innerHTML = show ? ICON_EYE_OFF : ICON_EYE;
      button.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
      button.setAttribute('aria-pressed', show);
    });
  }
}
