// Работа с сервером: запросы к API, сессия, сохранение записей списка

import { appState } from './state.js';

// Работа с сервером

class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const options = { method, credentials: 'same-origin' };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch('/api' + path, options);
  } catch (error) {
    throw new ApiError(0, 'Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.');
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(response.status, (data && data.detail) || 'Что-то пошло не так. Попробуйте позже.', (data && data.fields) || {});
  }
  return data;
}

// 401 — это гость. Обрыв сети или 500 пробрасываем наверх: иначе человек с рабочей сессией увидит себя незалогиненным
export async function loadSession() {
  try {
    appState.user = await api('/me');
    const items = await api('/library');
    appState.library = new Map(items.map(item => [item.album_id, item]));
  } catch (error) {
    if (error.status !== 401) throw error;
    appState.user = null;
    appState.library = new Map();
  }
}

export const isInList = id => Boolean(appState.library.get(id) && appState.library.get(id).status);

// Сервер удаляет строку, когда у альбома не осталось ни статуса, ни оценки, ни заметки
export async function saveEntry(albumId, changes) {
  const entry = await api('/library/' + albumId, { method: 'PUT', body: changes });
  if (entry.status || entry.rating || entry.note || entry.favorite) appState.library.set(albumId, entry);
  else appState.library.delete(albumId);
  return entry;
}
