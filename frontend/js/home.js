// Главная страница

import { api } from './api.js';
import { appState } from './state.js';
import { renderCards } from './ui.js';
import { albumDetails, byId, el, findAlbum, pluralAlbums, pluralize } from './utils.js';

// Генератор псевдослучайных чисел с начальным значением: при одном и том же значении порядок один и тот же
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Подборка недели: из лучших по оценке альбомов берутся случайные, но порядок зависит только от номера недели,поэтому в течение недели подборка одинакова у всех, а потом меняется
function weeklyPicks(limit = 6) {
  const weekNumber = Math.floor(Date.now() / (7 * 24 * 3600 * 1000));
  const random = mulberry32(weekNumber);
  const best = [...appState.albums].sort((a, b) => b.rating - a.rating || a.id - b.id).slice(0, Math.max(limit * 2, 8));
  for (let i = best.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [best[i], best[j]] = [best[j], best[i]];
  }
  return best.slice(0, limit);
}

// Главная

// «Случайный альбом»: показывает выбор прямо на странице, переход на страницу альбома по желанию
function initSurprise() {
  const button = byId('surprise-button');
  const cover = byId('surprise-cover');
  const text = byId('surprise-text');
  const open = byId('surprise-open');
  let lastId = 0;
  button.addEventListener('click', () => {
    const pool = appState.albums.filter(album => album.id !== lastId);
    if (!pool.length) return;
    const album = pool[Math.floor(Math.random() * pool.length)];
    lastId = album.id;
    cover.src = album.cover;
    cover.alt = `Обложка альбома «${album.title}», ${album.artist}`;
    text.textContent = `«${album.title}», ${albumDetails(album)}`;
    open.href = 'album.html?id=' + album.id;
    open.hidden = false;
    button.textContent = 'Выбрать другой';
    button.classList.add('button-secondary');
  });
}

// Блок внизу главной: содержание зависит от того, вошёл ли пользователь и что у него в списке
function renderCta() {
  const entries = [...appState.library.values()].filter(entry => entry.status && findAlbum(entry.album_id));
  const listening = entries.filter(entry => entry.status === 'listening');
  const waiting = entries.filter(entry => entry.status === 'want');
  const best = [...appState.albums].sort((a, b) => b.rating - a.rating || a.id - b.id);
  const titleOf = entry => '«' + findAlbum(entry.album_id).title + '»';
  let view;

  if (!appState.user) {
    view = {
      title: 'Создайте свою медиатеку',
      text: 'Регистрация бесплатна: список «Хочу послушать», оценки, заметки и рецензии будут всегда под рукой.',
      link: ['Создать аккаунт', 'login.html#register'], albums: best
    };
  } else if (listening.length) {
    view = {
      title: 'Продолжайте слушать',
      text: 'Сейчас в процессе: ' + listening.slice(0, 2).map(titleOf).join(', ') + (listening.length > 2 ? ' и другие.' : '.'),
      link: ['Открыть мой список', 'listen-later.html'], albums: listening.map(entry => findAlbum(entry.album_id))
    };
  } else if (waiting.length) {
    view = {
      title: 'Что послушать дальше',
      text: `Ждут своей очереди: ${pluralAlbums(waiting.length)}.`,
      link: ['Открыть мой список', 'listen-later.html'], albums: waiting.map(entry => findAlbum(entry.album_id))
    };
  } else {
    view = {
      title: 'Начните свой список',
      text: 'Выберите альбом в каталоге и добавьте его в список: здесь появится то, что вы слушаете.',
      link: ['Открыть каталог', 'catalog.html'], albums: best
    };
  }

  byId('cta-title').textContent = view.title;
  byId('cta-text').textContent = view.text;
  const link = byId('cta-link');
  link.textContent = view.link[0];
  link.setAttribute('href', view.link[1]);
  byId('cta-covers').replaceChildren(...view.albums.slice(0, 4).map(album =>
    el('li', {}, el('a', { href: 'album.html?id=' + album.id, 'aria-label': album.title },
      el('img', { src: album.cover, alt: '', width: 96, height: 96, loading: 'lazy' })))));
}

export function initHome() {
  const picks = weeklyPicks(6);
  renderCards(byId('featured'), picks);
  byId('hero-covers').replaceChildren(...picks.slice(0, 3).map(album =>
    el('img', { src: album.cover, alt: '', width: 210, height: 210 })));
  renderCards(byId('fresh'), [...appState.albums].sort((a, b) => b.year - a.year || b.id - a.id).slice(0, 6));
  initSurprise();

  const artists = new Set(appState.albums.map(album => album.artist)).size;
  const genres = new Set(appState.albums.map(album => album.genre)).size;
  byId('hero-stats').replaceChildren(
    ...[[appState.albums.length, ['альбом', 'альбома', 'альбомов']], [artists, ['исполнитель', 'исполнителя', 'исполнителей']], [genres, ['жанр', 'жанра', 'жанров']]]
      .map(([count, forms]) => el('li', {}, el('strong', { text: String(count) }), ' ' + pluralize(count, forms))));

  renderCta();

  // Жанры берутся с сервера: на главной нужны только самые частые. Фон плитки - обложка лучшего альбома жанра
  api('/genres?limit=6').then(data => {
    byId('genre-tiles').replaceChildren(...data.items.map(item => {
      const top = appState.albums.filter(album => album.genre === item.genre).sort((a, b) => b.rating - a.rating)[0];
      const tile = el('a', { class: 'tile', href: 'catalog.html?genre=' + encodeURIComponent(item.genre) },
        el('strong', { text: item.genre }), el('span', { text: pluralAlbums(item.count) }));
      if (top) tile.style.setProperty('--cover', `url("${encodeURI(top.cover)}")`);
      return el('li', {}, tile);
    }));
    byId('genres-section').hidden = false;
  }).catch(() => {
    // без жанров главная остаётся рабочей: блок просто не показывается
  });
}