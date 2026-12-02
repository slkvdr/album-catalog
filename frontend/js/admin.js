// Управление каталогом и сообщениями (администратор)

import { api } from './api.js';
import { setupForm } from './forms.js';
import { appState } from './state.js';
import { showToast } from './ui.js';
import { DEFAULT_COVER, byId, el, setStatus } from './utils.js';

// Управление каталогом (администратор) 

const adminRules = {
  title: value => value.trim() ? '' : 'Введите название.',
  artist: value => value.trim() ? '' : 'Введите исполнителя.',
  year: value => /^\d{4}$/.test(value.trim()) && Number(value) >= 1900 && Number(value) <= 2100 ? '' : 'Укажите год от 1900 до 2100.',
  rating: value => {
    const number = Number(value.replace(',', '.'));
    return value.trim() && number >= 1 && number <= 5 ? '' : 'Оценка — число от 1 до 5.';
  },
  genre: value => value.trim() ? '' : 'Укажите жанр.',
  style: value => value.trim() ? '' : 'Укажите точный жанр или стиль.',
  description: value => value.trim().length < 10 ? 'Описание — не короче 10 символов.' : ''
};

export function initAdmin() {
  if (!appState.user || !appState.user.is_admin) {
    byId('admin-denied').hidden = false;
    return;
  }
  byId('admin-area').hidden = false;

  const form = byId('admin-form');
  const list = byId('admin-list');
  const errorNode = byId('admin-error');
  const formTitle = byId('add-title');
  const submitButton = form.querySelector('button[type="submit"]');
  const cancelButton = byId('admin-cancel');
  let editingId = null;

  function renderGenreOptions() {
    byId('genre-options').replaceChildren(...[...new Set(appState.albums.map(album => album.genre))]
      .map(genre => el('option', { value: genre })));
  }

  function resetForm() {
    editingId = null;
    form.reset();
    form.querySelectorAll('.field-error').forEach(node => { node.textContent = ''; });
    form.querySelectorAll('[aria-invalid]').forEach(input => input.removeAttribute('aria-invalid'));
    formTitle.textContent = 'Добавить альбом';
    submitButton.textContent = 'Добавить альбом';
    cancelButton.hidden = true;
  }

  function startEditing(album) {
    resetForm();
    editingId = album.id;
    const values = {
      title: album.title, artist: album.artist, year: album.year, rating: album.base_rating,
      genre: album.genre, style: album.style, label: album.label || '', mb_title: album.mb_title || '',
      cover: album.cover === DEFAULT_COVER ? '' : album.cover, description: album.description
    };
    for (const [name, value] of Object.entries(values)) form.elements[name].value = value;
    formTitle.textContent = 'Изменить альбом';
    submitButton.textContent = 'Сохранить изменения';
    cancelButton.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    form.elements.title.focus({ preventScroll: true });
  }

  function createRow(album) {
    const edit = el('button', { type: 'button', class: 'button-secondary', text: 'Изменить' });
    edit.addEventListener('click', () => startEditing(album));

    // Удаление в два нажатия, чтобы не удалить альбом случайно
    const remove = el('button', { type: 'button', class: 'button-secondary', text: 'Удалить' });
    let armedTimer = 0;
    remove.addEventListener('click', async () => {
      if (!armedTimer) {
        remove.textContent = 'Точно удалить?';
        armedTimer = setTimeout(() => {
          armedTimer = 0;
          remove.textContent = 'Удалить';
        }, 4000);
        return;
      }
      clearTimeout(armedTimer);
      try {
        await api('/albums/' + album.id, { method: 'DELETE' });
        appState.albums = appState.albums.filter(other => other.id !== album.id);
        if (editingId === album.id) resetForm();
        setStatus(errorNode, '');
        renderList();
        showToast(`Альбом «${album.title}» удалён`);
      } catch (error) {
        setStatus(errorNode, error.message, true);
        armedTimer = 0;
        remove.textContent = 'Удалить';
      }
    });
    return el('li', { class: 'admin-row' },
      el('div', {}, el('strong', { text: album.title }), el('span', { class: 'admin-sub', text: `${album.artist}, ${album.year}` })),
      el('div', { class: 'admin-actions' }, edit, remove));
  }

  function renderList() {
    list.replaceChildren(...appState.albums.map(createRow));
    renderGenreOptions();
  }

  setupForm(form, adminRules, async values => {
    const body = {
      title: values.title,
      artist: values.artist,
      year: Number(values.year),
      genre: values.genre,
      style: values.style,
      rating: Number(values.rating.replace(',', '.')),
      label: values.label || null,
      mb_title: values.mb_title || null,
      cover: values.cover || null,
      description: values.description
    };
    if (editingId) {
      const album = await api('/albums/' + editingId, { method: 'PUT', body });
      appState.albums = appState.albums.map(other => other.id === album.id ? album : other);
      resetForm();
      showToast('Изменения сохранены');
    } else {
      appState.albums.push(await api('/albums', { method: 'POST', body }));
      form.reset();
      showToast('Альбом добавлен');
    }
    renderList();
  });
  cancelButton.addEventListener('click', resetForm);

  // сообщения из формы контактов 
  const messageList = byId('message-list');
  const messagesError = byId('messages-error');

  function renderMessages(messages) {
    byId('messages-count').textContent = messages.length ? String(messages.length) : '';
    byId('empty-messages').hidden = messages.length !== 0;
    messageList.replaceChildren(...messages.map(message => {
      const date = new Date(message.created_at.replace(' ', 'T') + 'Z')
        .toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
      const remove = el('button', { type: 'button', class: 'link-button', text: 'Удалить' });
      remove.addEventListener('click', async () => {
        try {
          await api('/messages/' + message.id, { method: 'DELETE' });
          showToast('Сообщение удалено');
          loadMessages();
        } catch (error) {
          setStatus(messagesError, error.message, true);
        }
      });
      return el('li', { class: 'message' },
        el('p', { class: 'message-meta' }, el('strong', { text: message.name }), ' · ',
          el('a', { href: 'mailto:' + message.email, text: message.email }), ' · ' + date),
        el('p', { text: message.text }),
        el('div', { class: 'message-actions' }, remove));
    }));
  }

  async function loadMessages() {
    try {
      renderMessages(await api('/messages'));
      setStatus(messagesError, '');
    } catch (error) {
      setStatus(messagesError, error.message, true);
    }
  }

  renderList();
  loadMessages();
}
