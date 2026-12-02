// Справочники и общие вспомогательные функции

import { appState } from './state.js';

// Справочники

export const STATUSES = {
  want: 'Хочу послушать',
  listening: 'Слушаю',
  listened: 'Прослушано'
};


export const DEFAULT_COVER = 'img/placeholder.svg';

// Общие функции

export const byId = id => document.getElementById(id);
export const findAlbum = id => appState.albums.find(album => album.id === id);
export const decadeOf = album => Math.floor(album.year / 10) * 10;
export const normalize = text => text.toLowerCase().replace(/ё/g, 'е').trim();
export const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1);
export const albumDetails = album => `${album.artist}, ${album.year}, ${album.style}`;

// Склонение: pluralize(2, ['альбом', 'альбома', 'альбомов']) - «альбома»
export function pluralize(n, [one, few, many]) {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return one;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return few;
  return many;
}

export const pluralAlbums = n => `${n} ${pluralize(n, ['альбом', 'альбома', 'альбомов'])}`;

export function formatRating(value) {
  return value.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatTime(ms) {
  const totalSeconds = Math.round(ms / 1000);
  return Math.floor(totalSeconds / 60) + ':' + String(totalSeconds % 60).padStart(2, '0');
}

// Короткая запись для создания элементов: el('p', { class: 'x', text: '...' }, child1, child2)
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name === 'text') node.textContent = value;
    else node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

export function showBanner(text) {
  const main = document.querySelector('main');
  const old = main.querySelector('.banner');
  if (old) old.remove();
  main.prepend(el('p', { class: 'banner', role: 'alert', text }));
}

export function setStatus(node, text, isError = false) {
  node.textContent = text;
  node.classList.toggle('is-error', isError);
}
