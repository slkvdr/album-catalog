// Страница «Мой список»

import { saveEntry } from './api.js';
import { appState } from './state.js';
import { setupNote, showToast } from './ui.js';
import { STATUSES, albumDetails, byId, el, findAlbum, normalize, setStatus } from './utils.js';

// Мой список 

export function initMyList() {
  if (!appState.user) {
    byId('list-login').hidden = false;
    return;
  }
  byId('list-area').hidden = false;

  const rows = byId('rows');
  const template = byId('row-template');
  const emptyMessage = byId('empty-list');
  const noMatches = byId('no-matches');
  const errorNode = byId('list-error');
  const searchInput = byId('list-search');
  const state = { filter: 'all', sort: 'recent', query: '' };

  const filterNames = { all: 'Все', ...STATUSES, favorite: 'Любимое' };
  const sortNames = { recent: 'Недавние', rating: 'По оценке', year: 'По году', title: 'А–Я' };
  // Альбомы приходят с сервера от новых к старым, поэтому «недавние» не меняют порядок
  const sorters = {
    recent: () => 0,
    rating: (a, b) => (b.entry.rating || 0) - (a.entry.rating || 0),
    year: (a, b) => b.album.year - a.album.year,
    title: (a, b) => a.album.title.localeCompare(b.album.title, 'ru')
  };
  const belongs = (entry, key) => key === 'all' || (key === 'favorite' ? Boolean(entry.favorite) : entry.status === key);

  function makeButtons(container, names, key, className) {
    const buttons = Object.entries(names).map(([value, label]) => {
      const button = el('button', { type: 'button', class: className, 'aria-pressed': 'false', text: label });
      button.dataset.value = value;
      button.addEventListener('click', () => {
        state[key] = value;
        render();
      });
      return button;
    });
    container.replaceChildren(...buttons);
    return buttons;
  }
  const filterButtons = makeButtons(byId('list-tabs'), filterNames, 'filter', 'list-tab');
  const sortButtons = makeButtons(byId('list-sort'), sortNames, 'sort', 'segment');

  // В списке видны альбомы со статусом и отмеченные «любимыми»
  const inList = entry => (entry.status || entry.favorite) && findAlbum(entry.album_id);

  async function update(albumId, changes) {
    setStatus(errorNode, '');
    try {
      await saveEntry(albumId, changes);
    } catch (error) {
      setStatus(errorNode, error.message, true);
    }
    render();
  }

  function render() {
    const items = [...appState.library.values()].filter(inList).map(entry => ({ entry, album: findAlbum(entry.album_id) }));

    filterButtons.forEach(button => {
      const key = button.dataset.value;
      const count = items.filter(item => belongs(item.entry, key)).length;
      button.replaceChildren(filterNames[key], el('span', { class: 'list-count', text: String(count) }));
      button.setAttribute('aria-pressed', key === state.filter);
    });
    sortButtons.forEach(button => button.setAttribute('aria-pressed', button.dataset.value === state.sort));

    const query = normalize(state.query);
    const shown = items
      .filter(item => belongs(item.entry, state.filter))
      .filter(({ entry, album }) => normalize(`${album.title} ${album.artist} ${entry.note}`).includes(query))
      .sort(sorters[state.sort]);

    emptyMessage.hidden = items.length !== 0;
    noMatches.hidden = items.length === 0 || shown.length !== 0;
    rows.replaceChildren(...shown.map(createRow));
  }

  function createRow({ entry, album }) {
    const row = template.content.firstElementChild.cloneNode(true);

    const image = row.querySelector('img');
    image.src = album.cover;
    image.alt = `Обложка альбома «${album.title}»`;
    const link = row.querySelector('a');
    link.textContent = album.title;
    link.href = 'album.html?id=' + album.id;
    row.querySelector('.row-details').textContent = albumDetails(album);

    const stars = [1, 2, 3, 4, 5].map(value => {
      const star = el('button', {
        type: 'button', class: value <= (entry.rating || 0) ? 'star on' : 'star',
        'aria-label': `${value} из 5`, 'aria-pressed': String(value === entry.rating), text: value <= (entry.rating || 0) ? '★' : '☆'
      });
      star.addEventListener('click', () => update(album.id, { rating: entry.rating === value ? null : value }));
      return star;
    });
    row.querySelector('.row-stars').replaceChildren(el('span', { class: 'row-rating-label', text: 'Оценка' }), ...stars);

    const menu = row.querySelector('.status-menu');
    const current = entry.status || '';
    row.querySelector('.status-current').textContent = current ? STATUSES[current] : 'Без статуса';
    row.querySelector('.menu-list').replaceChildren(...[['', 'Без статуса'], ...Object.entries(STATUSES)].map(([value, text]) => {
      const button = el('button', { type: 'button', class: 'menu-item', text, 'aria-current': String(value === current) });
      button.addEventListener('click', () => {
        menu.open = false;
        if (value !== current) update(album.id, { status: value || null });
      });
      return el('li', {}, button);
    }));
    menu.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });

    const favorite = row.querySelector('.fav-button');
    favorite.setAttribute('aria-pressed', Boolean(entry.favorite));
    favorite.firstElementChild.textContent = entry.favorite ? '♥' : '♡';
    favorite.addEventListener('click', () => update(album.id, { favorite: !entry.favorite }));

    row.querySelector('.row-remove').addEventListener('click', async () => {
      const previous = { status: entry.status, favorite: Boolean(entry.favorite) };
      await update(album.id, { status: null, favorite: false });
      if (!errorNode.textContent) {
        showToast('Альбом убран из списка', { label: 'Отменить', run: () => update(album.id, previous) });
      }
    });

    setupNote({
      field: row.querySelector('.row-note'),
      status: row.querySelector('.autosave'),
      clearButton: row.querySelector('.note-clear'),
      albumId: album.id,
      note: entry.note
    });
    return row;
  }

  searchInput.addEventListener('input', () => {
    state.query = searchInput.value;
    render();
  });
  // открытое меню статуса закрывается по клику вне его
  document.addEventListener('click', event => {
    for (const menu of rows.querySelectorAll('.status-menu[open]')) {
      if (!menu.contains(event.target)) menu.open = false;
    }
  });
  render();
}