// Страница альбома

import { saveEntry } from './api.js';
import { loadTracklist } from './itunes.js';
import { initReviews } from './reviews.js';
import { appState } from './state.js';
import { renderCards, setupNote, showToast } from './ui.js';
import { STATUSES, byId, capitalize, decadeOf, el, findAlbum, setStatus } from './utils.js';

function similarAlbums(album, limit = 4) {
  return appState.albums
    .filter(other => other.id !== album.id)
    .map(other => ({
      other,
      score: (other.genre === album.genre ? 2 : 0) + (decadeOf(other) === decadeOf(album) ? 1 : 0)
    }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || Math.abs(a.other.year - album.year) - Math.abs(b.other.year - album.year))
    .slice(0, limit)
    .map(item => item.other);
}

// мой список, оценка, любимое и заметка (хранятся на сервере) 
// Оценка, статус, заметка и «любимое» независимы: альбом можно оценить, не добавляя в список

function initMyPanel(album, onChange) {
  if (!appState.user) {
    byId('my-login').hidden = false;
    return;
  }
  byId('my-controls').hidden = false;
  byId('my-rating-block').hidden = false;
  byId('note-section').hidden = false;

  const errorNode = byId('my-status');
  const ratingError = byId('rating-status');
  const menu = byId('list-menu');
  const summary = byId('list-summary');
  const stars = Array.from(document.querySelectorAll('#stars-input .star'));
  const hint = byId('my-rating-hint');
  const favorite = byId('fav-button');

  async function run(errorTarget, action) {
    try {
      await action();
      setStatus(errorTarget, '');
      onChange();
    } catch (error) {
      setStatus(errorTarget, error.message, true);
    }
    refresh();
  }

  const options = [...Object.entries(STATUSES), [null, 'Убрать из списка']].map(([status, text]) => {
    const button = el('button', { type: 'button', class: status ? 'menu-item' : 'menu-item menu-remove', text });
    button.addEventListener('click', async () => {
      menu.open = false;
      const previous = appState.library.get(album.id)?.status ?? null;
      await run(errorNode, () => saveEntry(album.id, { status }));
      if (status === null && previous && !errorNode.textContent) {
        showToast('Альбом убран из списка', {
          label: 'Отменить',
          run: () => run(errorNode, () => saveEntry(album.id, { status: previous }))
        });
      }
    });
    return { status, item: el('li', {}, button), button };
  });
  byId('list-options').replaceChildren(...options.map(option => option.item));

  // меню закрывается по клику вне его и по Escape
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      menu.open = false;
      summary.focus();
    }
  });

  function refresh() {
    const entry = appState.library.get(album.id);
    const status = entry && entry.status;
    summary.textContent = status ? '✓ ' + STATUSES[status] : '+ Добавить в список';
    menu.classList.toggle('in-list', Boolean(status));
    options.forEach(({ status: value, item, button }) => {
      if (value === null) item.hidden = !status;
      else button.setAttribute('aria-current', value === status);
    });

    const isFavorite = Boolean(entry && entry.favorite);
    favorite.setAttribute('aria-pressed', isFavorite);
    favorite.firstElementChild.textContent = isFavorite ? '♥' : '♡';

    const rating = entry && entry.rating ? entry.rating : 0;
    stars.forEach(star => {
      star.classList.toggle('on', Number(star.dataset.value) <= rating);
      star.setAttribute('aria-pressed', Number(star.dataset.value) === rating);
    });
    hint.textContent = rating ? rating + ' из 5' : 'Нажмите на звезду';
  }

  favorite.addEventListener('click', () =>
    run(errorNode, () => saveEntry(album.id, { favorite: !(appState.library.get(album.id)?.favorite) })));

  stars.forEach(star => star.addEventListener('click', () => {
    const value = Number(star.dataset.value);
    const current = appState.library.get(album.id);
    const rating = current && current.rating === value ? null : value; // повторный клик снимает оценку
    run(ratingError, () => saveEntry(album.id, { rating }));
  }));

  const entry = appState.library.get(album.id);
  setupNote({
    field: byId('note'),
    status: byId('note-status'),
    clearButton: byId('note-clear'),
    albumId: album.id,
    note: entry ? entry.note : ''
  });
  refresh();
}

export function initAlbum() {
  byId('back-link').addEventListener('click', event => {
    const cameFromSite = document.referrer && new URL(document.referrer).origin === location.origin;
    if (cameFromSite && history.length > 1) {
      event.preventDefault();
      history.back();
    }
  });

  const id = Number(new URLSearchParams(location.search).get('id'));
  const album = findAlbum(id);

  if (!album) {
    byId('not-found').hidden = false;
    byId('album-title').textContent = 'Альбом не найден';
    document.title = 'Альбом не найден — LOOP';
    return;
  }

  document.title = `${album.title} — LOOP`;
  byId('album-title').textContent = album.title;
  const cover = byId('album-cover');
  cover.src = album.cover;
  cover.alt = `Обложка альбома «${album.title}», ${album.artist}`;
  byId('album-artist').textContent = album.artist;
  byId('album-meta').textContent = `${album.year}, ${album.style}` + (album.label ? `, лейбл ${album.label}` : '');

  byId('album-description').textContent = album.description;

  const facts = [
    ['Исполнитель', album.artist],
    ['Год выпуска', album.year],
    ['Жанр', capitalize(album.style)],
    ['Тип', 'Студийный альбом']
  ];
  if (album.label) facts.push(['Лейбл', album.label]);
  const lengthCell = el('dd', { text: 'Определяется по треклисту' });
  byId('album-facts').append(
    ...facts.flatMap(([term, value]) => [el('dt', { text: term }), el('dd', { text: String(value) })]),
    el('dt', { text: 'Длительность' }), lengthCell);

  const similar = similarAlbums(album);
  if (similar.length) {
    renderCards(byId('similar-grid'), similar);
    byId('similar').hidden = false;
  }

  const reviews = initReviews(album);
  initMyPanel(album, reviews.refreshSummary);
  byId('album').hidden = false;
  loadTracklist(album, byId('tracklist'), lengthCell);
}
