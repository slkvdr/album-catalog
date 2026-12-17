// Каталог: поиск, фильтры, сортировка и страницы. Всё считает сервер (/api/catalog), в браузер приходит одна страница

import { api } from './api.js';
import { renderCards } from './ui.js';
import { byId, el, pluralAlbums } from './utils.js';

const PER_PAGE = 12;
const SEARCH_DELAY_MS = 250;

const sortNames = {
  default: 'По умолчанию', title: 'По названию', 'year-asc': 'Сначала старые',
  'year-desc': 'Сначала новые', rating: 'Сначала с высокой оценкой'
};

export function initCatalog() {
  const form = byId('filters');
  const searchInput = form.elements.search;
  const sortMenu = byId('sort-menu');
  const grid = byId('grid');
  const info = byId('results-info');
  const emptyMessage = byId('empty-message');
  const resetButton = byId('reset-button');
  const pager = byId('pager');

  const state = { query: '', genre: 'all', decade: 'all', sort: 'default', page: 1 };

  // Ссылки с главной открывают каталог сразу с фильтром: catalog.html?genre=...&decade=...&q=...
  const params = new URLSearchParams(location.search);
  state.genre = params.get('genre') || 'all';
  state.decade = /^\d{4}$/.test(params.get('decade') || '') ? params.get('decade') : 'all';
  state.query = params.get('q') || '';
  state.sort = params.get('sort') in sortNames ? params.get('sort') : 'default';
  state.page = Math.max(1, Number(params.get('page')) || 1);
  searchInput.value = state.query;

  // Адрес страницы отражает фильтры, чтобы ссылкой можно было поделиться
  function syncUrl() {
    const next = new URLSearchParams();
    if (state.query.trim()) next.set('q', state.query.trim());
    if (state.genre !== 'all') next.set('genre', state.genre);
    if (state.decade !== 'all') next.set('decade', state.decade);
    if (state.sort !== 'default') next.set('sort', state.sort);
    if (state.page > 1) next.set('page', String(state.page));
    const text = next.toString();
    history.replaceState(null, '', location.pathname + (text ? '?' + text : ''));
  }

  // Десятилетий немного: кнопки строятся из списка, который отдаёт сервер
  function makeChips(container, key, options) {
    const buttons = options.map(({ value, label }) => {
      const button = el('button', { type: 'button', class: 'chip', text: label, 'aria-pressed': 'false' });
      button.dataset.value = String(value);
      button.addEventListener('click', () => {
        state[key] = String(value);
        state.page = 1;
        refresh();
      });
      return button;
    });
    container.replaceChildren(...buttons);
    return () => buttons.forEach(button => button.setAttribute('aria-pressed', button.dataset.value === state[key]));
  }

  // Жанры приходят с сервера. В ряду видны самые частые, остальные ищутся и выбираются в панели «Все жанры»
  function setupGenreFilter() {
    const chipBox = byId('genre-chips');
    const picker = byId('genre-picker');
    const searchBox = byId('genre-search');
    const list = byId('genre-list');
    const TOP = 5;
    const more = el('button', { type: 'button', class: 'chip chip-more', text: 'Все жанры', 'aria-expanded': 'false', 'aria-controls': 'genre-picker' });
    let top = [];
    let listRequest = 0;
    let listTimer = 0;

    function choose(value) {
      state.genre = value;
      state.page = 1;
      close();
      refresh();
    }

    async function loadList() {
      const id = ++listRequest;
      const query = new URLSearchParams({ q: searchBox.value.trim(), limit: '50' });
      let data;
      try {
        data = await api('/genres?' + query);
      } catch (error) {
        if (id === listRequest) list.replaceChildren(el('li', { class: 'status', text: 'Не удалось загрузить жанры' }));
        return;
      }
      if (id !== listRequest) return;
      const rows = data.items.map(({ genre, count }) => {
        const button = el('button', { type: 'button', class: 'genre-option', 'aria-current': String(state.genre === genre) },
          el('span', { text: genre }), el('span', { class: 'genre-count', text: String(count) }));
        button.addEventListener('click', () => choose(genre));
        return el('li', {}, button);
      });
      if (!rows.length) rows.push(el('li', { class: 'status', text: 'Такого жанра нет' }));
      else if (data.total > data.items.length) {
        rows.push(el('li', { class: 'status', text: `Показаны ${data.items.length} из ${data.total}: уточните поиск` }));
      }
      list.replaceChildren(...rows);
    }

    function open() {
      picker.hidden = false;
      more.setAttribute('aria-expanded', 'true');
      loadList();
      searchBox.focus();
    }

    function close() {
      picker.hidden = true;
      more.setAttribute('aria-expanded', 'false');
      searchBox.value = '';
    }

    // Ряд кнопок: «Все», самые частые жанры и выбранный жанр, если он не входит в самые частые
    function sync() {
      const values = ['all', ...top.map(item => item.genre)];
      if (state.genre !== 'all' && !values.includes(state.genre)) values.push(state.genre);
      const chips = values.map(value => {
        const chip = el('button', { type: 'button', class: 'chip', text: value === 'all' ? 'Все' : value, 'aria-pressed': String(state.genre === value) });
        chip.addEventListener('click', () => choose(value));
        return chip;
      });
      chipBox.replaceChildren(...chips, more);
    }

    api('/genres?limit=' + TOP).then(data => {
      top = data.items;
      sync();
    }).catch(() => {
      // без рядка частых жанров каталог работает: остаётся «Все» и панель
    });

    more.addEventListener('click', () => (picker.hidden ? open() : close()));
    searchBox.addEventListener('input', () => {
      clearTimeout(listTimer);
      listTimer = setTimeout(loadList, 200);
    });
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

    sync();
    return { sync, close };
  }

  let syncDecades = () => {};
  api('/decades').then(items => {
    syncDecades = makeChips(byId('decade-chips'), 'decade',
      [{ value: 'all', label: 'Любое' }, ...items.map(({ decade }) => ({ value: decade, label: decade + '-е' }))]);
    syncDecades();
  }).catch(() => {
    // без десятилетий остальные фильтры работают
  });
  const genreFilter = setupGenreFilter();

  // Номер запроса: ответ устаревшего запроса (медленный, пришёл позже нового) выбрасывается
  let requestId = 0;

  async function load() {
    const id = ++requestId;
    const query = new URLSearchParams({ sort: state.sort, page: String(state.page), per_page: String(PER_PAGE) });
    if (state.query.trim()) query.set('q', state.query.trim());
    if (state.genre !== 'all') query.set('genre', state.genre);
    if (state.decade !== 'all') query.set('decade', state.decade);

    grid.setAttribute('aria-busy', 'true');
    let data;
    try {
      data = await api('/catalog?' + query);
    } catch (error) {
      if (id !== requestId) return;
      grid.removeAttribute('aria-busy');
      info.textContent = error.message;
      return;
    }
    if (id !== requestId) return;
    grid.removeAttribute('aria-busy');

    state.page = data.page;
    syncUrl();
    renderCards(grid, data.items);
    info.textContent = 'Найдено: ' + pluralAlbums(data.total);
    emptyMessage.hidden = data.total !== 0;
    renderPager(data);
  }

  function renderPager({ page, pages }) {
    pager.hidden = pages <= 1;
    if (pages <= 1) return;
    const go = target => {
      state.page = target;
      refresh();
      byId('results-title').scrollIntoView({ block: 'start' });
    };
    const previous = el('button', { type: 'button', class: 'button-secondary', text: '← Назад' });
    const next = el('button', { type: 'button', class: 'button-secondary', text: 'Вперёд →' });
    previous.disabled = page <= 1;
    next.disabled = page >= pages;
    previous.addEventListener('click', () => go(page - 1));
    next.addEventListener('click', () => go(page + 1));
    pager.replaceChildren(previous, el('span', { class: 'pager-info', text: `Страница ${page} из ${pages}` }), next);
  }

  // Обновляет подсветку фильтров сразу, а список альбомов — когда придёт ответ сервера
  function refresh() {
    genreFilter.sync();
    syncDecades();
    byId('sort-current').textContent = sortNames[state.sort];
    sortButtons.forEach(button => button.setAttribute('aria-current', button.dataset.value === state.sort));
    resetButton.hidden = !(state.query.trim() || state.genre !== 'all' || state.decade !== 'all' || state.sort !== 'default');
    load();
  }

  const sortButtons = Object.entries(sortNames).map(([value, text]) => {
    const button = el('button', { type: 'button', class: 'menu-item', text });
    button.dataset.value = value;
    button.addEventListener('click', () => {
      state.sort = value;
      state.page = 1;
      sortMenu.open = false;
      refresh();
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
    Object.assign(state, { query: '', genre: 'all', decade: 'all', sort: 'default', page: 1 });
    genreFilter.close();
    searchInput.value = '';
    refresh();
    searchInput.focus();
  }

  // Поиск работает при вводе с небольшой задержкой, чтобы не слать запрос на каждую букву; кнопка «Найти» и Enter ищут сразу
  let searchTimer = 0;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = searchInput.value;
      state.page = 1;
      refresh();
    }, SEARCH_DELAY_MS);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    clearTimeout(searchTimer);
    state.query = searchInput.value;
    state.page = 1;
    refresh();
  });
  resetButton.addEventListener('click', resetAll);
  byId('empty-reset').addEventListener('click', resetAll);

  refresh();
}
