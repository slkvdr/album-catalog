// Раздел «Полки»: список открытых полок. Нажатие на имя открывает полку

import { api } from './api.js';
import { appState } from './state.js';
import { byId, el, pluralAlbums, setStatus } from './utils.js';

export async function initShelves() {
  const status = byId('shelves-status');
  const list = byId('shelves-list');

  let shelves;
  try {
    shelves = await api('/shelves');
  } catch (error) {
    setStatus(status, error.message, true);
    return;
  }

  if (!shelves.length) {
    setStatus(status, 'Пока ни одной открытой полки. ' + (appState.user ? 'Станьте первым: откройте свою в личном кабинете.' : 'Войдите и откройте свою в личном кабинете.'));
    return;
  }
  status.hidden = true;
  list.replaceChildren(...shelves.map(shelf => el('li', {},
    el('a', { class: 'shelf-tile', href: 'shelf.html?t=' + encodeURIComponent(shelf.token) },
      el('strong', { text: shelf.owner }),
      el('span', { text: 'Прослушано: ' + pluralAlbums(shelf.listened) })))));
}
