// Каталог: поиск, фильтры, сортировка

import { appState } from './state.js';
import { renderCards } from './ui.js';
import { byId, decadeOf, el, normalize, pluralAlbums } from './utils.js';

// Каталог: поиск, фильтры, сортировка

export function initCatalog() {
  const form = byId('filters');
  const searchInput = form.elements.search;
  const sortMenu = byId('sort-menu');
  const grid = byId('grid');
  const info = byId('results-info');
  const emptyMessage = byId('empty-message');
  const resetButton = byId('reset-button');

  const state = { query: '', genre: 'all', decade: 'all', sort: 'default' };

  // Ссылки с главной открывают каталог сразу с фильтром: catalog.html?genre=...&decade=...&q=...
  const params = new URLSearchParams(location.search);
  state.genre = params.get('genre') || 'all';
  state.decade = params.get('decade') || 'all';
  state.query = params.get('q') || '';
  searchInput.value = state.query;

  const sorters = {
    default: () => 0,
    title: (a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }),
    'year-asc': (a, b) => a.year - b.year || a.title.localeCompare(b.title),
    'year-desc': (a, b) => b.year - a.year || a.title.localeCompare(b.title),
    rating: (a, b) => b.rating - a.rating || a.title.localeCompare(b.title)
  };

  // Десятилетий немного, поэтому кнопки строятся сразу из каталога
  function makeChips(container, key, options) {
    const buttons = options.map(({ value, label }) => {
      const button = el('button', { type: 'button', class: 'chip', text: label, 'aria-pressed': 'false' });
      button.dataset.value = String(value);
      button.addEventListener('click', () => {
        state[key] = String(value);
        render();
      });
      return button;
    });
    container.replaceChildren(...buttons);
    return () => buttons.forEach(button => button.setAttribute('aria-pressed', button.dataset.value === state[key]));
  }

  // Жанры строятся из каталога. В ряду видны самые частые, остальные ищутся и выбираются в панели, которая открывается кнопкой «Все жанры»
  function setupGenreFilter() {
    const chipBox = byId('genre-chips');
    const picker = byId('genre-picker');
    const searchBox = byId('genre-search');
    const list = byId('genre-list');
    const TOP = 5;
    const more = el('button', { type: 'button', class: 'chip chip-more', text: 'Все жанры', 'aria-expanded': 'false', 'aria-controls': 'genre-picker' });

    function genreCounts() {
      const counts = new Map();
      for (const album of appState.albums) counts.set(album.genre, (counts.get(album.genre) || 0) + 1);
      return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'));
    }

    function choose(value) {
      state.genre = value;
      close();
      render();
    }

    function open() {
      picker.hidden = false;
      more.setAttribute('aria-expanded', 'true');
      searchBox.focus();
    }

    function close() {
      picker.hidden = true;
      more.setAttribute('aria-expanded', 'false');
      searchBox.value = '';
    }

    // Ряд кнопок: «Все», самые частые жанры и выбранный жанр, если он не входит в самые частые
    function renderChips(genres) {
      const top = genres.slice(0, TOP).map(([genre]) => genre);
      const values = ['all', ...top];
      if (state.genre !== 'all' && !top.includes(state.genre)) values.push(state.genre);
      const chips = values.map(value => {
        const chip = el('button', { type: 'button', class: 'chip', text: value === 'all' ? 'Все' : value, 'aria-pressed': String(state.genre === value) });
        chip.addEventListener('click', () => choose(value));
        return chip;
      });
      chipBox.replaceChildren(...chips, more);
    }

    // Панель: все жанры с числом альбомов, поиск работает по мере ввода
    function renderList(genres) {
      const query = normalize(searchBox.value);
      const found = genres.filter(([genre]) => normalize(genre).includes(query));
      list.replaceChildren(...(found.length
        ? found.map(([genre, count]) => {
          const button = el('button', { type: 'button', class: 'genre-option', 'aria-current': String(state.genre === genre) },
            el('span', { text: genre }), el('span', { class: 'genre-count', text: String(count) }));
          button.addEventListener('click', () => choose(genre));
          return el('li', {}, button);
        })
        : [el('li', { class: 'status', text: 'Такого жанра нет' })]));
    }

    function sync() {
      const genres = genreCounts();
      renderChips(genres);
      renderList(genres);
    }

    more.addEventListener('click', () => (picker.hidden ? open() : close()));
    searchBox.addEventListener('input', () => renderList(genreCounts()));
    searchBox.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      const first = list.querySelector('.genre-option');
      if (first) first.click();
    });
    picker.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        close();
        more.focus();
      }
    });
    // панель закрывается по клику вне её
    document.addEventListener('click', event => {
      if (!picker.hidden && !picker.contains(event.target) && !more.contains(event.target)) close();
    });

    return { sync, close };
  }

  const decades = [...new Set(appState.albums.map(decadeOf))].sort();
  const syncDecades = makeChips(byId('decade-chips'), 'decade',
    [{ value: 'all', label: 'Любое' }, ...decades.map(decade => ({ value: decade, label: decade + '-е' }))]);
  const genreFilter = setupGenreFilter();

  function render() {
    const query = normalize(state.query);
    const found = appState.albums
      .filter(album => normalize(album.title + ' ' + album.artist).includes(query))
      .filter(album => state.genre === 'all' || album.genre === state.genre)
      .filter(album => state.decade === 'all' || decadeOf(album) === Number(state.decade))
      .sort(sorters[state.sort]);

    genreFilter.sync();
    syncDecades();
    renderCards(grid, found);
    info.textContent = 'Найдено: ' + pluralAlbums(found.length);
    byId('sort-current').textContent = sortNames[state.sort];
    sortButtons.forEach(button => button.setAttribute('aria-current', button.dataset.value === state.sort));
    emptyMessage.hidden = found.length !== 0;
    resetButton.hidden = !(state.query || state.genre !== 'all' || state.decade !== 'all' || state.sort !== 'default');
  }

  const sortNames = {
    default: 'По умолчанию', title: 'По названию', 'year-asc': 'Сначала старые',
    'year-desc': 'Сначала новые', rating: 'Сначала с высокой оценкой'
  };
  const sortButtons = Object.entries(sortNames).map(([value, text]) => {
    const button = el('button', { type: 'button', class: 'menu-item', text });
    button.dataset.value = value;
    button.addEventListener('click', () => {
      state.sort = value;
      sortMenu.open = false;
      render();
    });
    return button;
  });
  byId('sort-options').replaceChildren(...sortButtons.map(button => el('li', {}, button)));
  // меню закрывается по клику вне его и по Escape
  document.addEventListener('click', event => {
    if (!sortMenu.contains(event.target)) sortMenu.open = false;
  });
  sortMenu.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      sortMenu.open = false;
      sortMenu.querySelector('summary').focus();
    }
  });

  function resetAll() {
    Object.assign(state, { query: '', genre: 'all', decade: 'all', sort: 'default' });
    genreFilter.close();
    searchInput.value = '';
    render();
    searchInput.focus();
  }

  // Поиск работает при вводе, кнопка «Найти» и Enter дают тот же результат
  searchInput.addEventListener('input', () => {
    state.query = searchInput.value;
    render();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    state.query = searchInput.value;
    render();
  });
  resetButton.addEventListener('click', resetAll);
  byId('empty-reset').addEventListener('click', resetAll);

  render();
}
