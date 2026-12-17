// Публичная полка: список прослушанных альбомов по секретной ссылке shelf.html?t=...

import { api } from './api.js';
import { renderCards } from './ui.js';
import { byId, el, formatRating, pluralAlbums, setStatus } from './utils.js';

const starsText = rating => '★'.repeat(rating) + '☆'.repeat(5 - rating);

export async function initShelf() {
  const status = byId('shelf-status');
  const grid = byId('shelf-grid');
  const token = new URLSearchParams(location.search).get('t') || '';

  let data;
  try {
    data = await api('/shelf/' + encodeURIComponent(token));
  } catch (error) {
    // 404: ссылка неверная или полку закрыли; остальные ошибки показываем как есть
    setStatus(status, error.status === 404 ? 'Полка не найдена: ссылка неверная или владелец её закрыл.' : error.message, true);
    return;
  }

  byId('shelf-title').textContent = 'Полка: ' + data.owner;
  document.title = `Полка: ${data.owner} — LOOP`;
  byId('shelf-subtitle').textContent = 'Прослушано: ' + pluralAlbums(data.items.length);
  if (!data.items.length) {
    setStatus(status, 'Здесь пока ничего нет: владелец ещё не отметил альбомы прослушанными.');
    return;
  }
  status.hidden = true;

  renderCards(grid, data.items);
  // Под карточкой — оценка владельца полки (общая оценка уже на обложке)
  data.items.forEach((item, index) => {
    const parts = [];
    if (item.my_rating) parts.push(starsText(item.my_rating));
    if (item.favorite) parts.push('♥ любимое');
    if (!parts.length) return;
    const note = el('p', { class: 'shelf-note', text: parts.join(' · ') });
    if (item.my_rating) note.setAttribute('aria-label', `Оценка ${data.owner}: ${item.my_rating} из 5` + (item.favorite ? ', любимое' : ''));
    grid.children[index].querySelector('article').append(note);
  });
}
