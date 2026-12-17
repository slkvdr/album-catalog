// Внешний источник данных: треклисты из iTunes Search API

import { el, formatTime } from './utils.js';

// внешний источник данных: iTunes Search API (Apple, ключ не нужен), запросы через наш сервер

// Запросы идут через наш сервер (он обращается к iTunes и кэширует ответы)
const ITUNES_URL = '/api/itunes';

// Треклисты в браузере хранятся неделю (на сервере кэш — 30 дней)
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Ошибка загрузки с причиной: 'network' (нет связи), 'limit' (источник ограничил запросы), 'not-found' (альбома нет в источнике)
class SourceError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

async function fetchJson(url) {
  let response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new SourceError('network', 'Запрос не дошёл до источника: ' + error.message);
  }
  if (response.status === 403 || response.status === 429) throw new SourceError('limit', 'HTTP ' + response.status);
  if (!response.ok) throw new SourceError('network', 'HTTP ' + response.status);
  return response.json();
}

// Название для сравнения: без регистра, диакритики, скобок, знаков препинания и «ё»
const comparable = text => text.toLowerCase().replace(/ё/g, 'е').normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
  .replace(/[^\p{L}\p{N}\s]/gu, '')
  .replace(/\s+/g, ' ').trim();

// Apple часто отдаёт переиздания (deluxe, remastered): берём издание того же исполнителя, название которого совпадает с нашим, а из нескольких - самое короткое и раннее.
// Если такого альбома в выдаче нет, лучше показать «не найден», чем чужой альбом того же исполнителя
function pickAlbum(results, album) {
  const title = comparable(album.mb_title || album.title);
  const artist = comparable(album.artist);
  const nameOf = item => comparable(item.collectionName || '');
  const matching = results.filter(item => {
    const name = comparable(item.artistName || '');
    return name && (name.includes(artist) || artist.includes(name)) && nameOf(item).startsWith(title);
  });
  const exact = item => nameOf(item) === title ? 0 : 1;
  // сингл или EP из пары треков не подходит, если есть полноценные издания
  const full = matching.filter(item => item.trackCount > 3);
  return (full.length ? full : matching).sort((a, b) =>
    exact(a) - exact(b)
    || (a.collectionName || '').length - (b.collectionName || '').length
    || (a.releaseDate || '').localeCompare(b.releaseDate || ''))[0];
}

const parseTime = text => text.split(':').reduce((total, part) => total * 60 + Number(part), 0) * 1000;

// Возвращает { discs, source }: диски с треками и название источника для подписи под списком
async function fetchTracklist(album) {
  // Если в базе у альбома есть свой треклист (в iTunes его нет), внешний источник не нужен
  if (album.tracks && album.tracks.length) {
    return { discs: [album.tracks.map(([title, time]) => ({ title, length: parseTime(time) }))], source: 'добавлено вручную' };
  }

  const cacheKey = 'loop-tracks-v5-' + album.id;
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey));
    if (cached && Array.isArray(cached.discs) && Date.now() - cached.savedAt < CACHE_TTL_MS) {
      return { discs: cached.discs, source: 'Apple iTunes' };
    }
    if (cached) localStorage.removeItem(cacheKey);
  } catch (error) {
    // нет кэша - загружаем заново
  }

  // country=us: каталог американского магазина, чтобы результат не зависел от страны пользователя.
  // Сначала ищем по исполнителю и названию, если не нашлось - только по названию
  const title = album.mb_title || album.title;
  const store = 'country=us&media=music';
  const seen = [];
  let release;
  for (const query of [`${album.artist} ${title}`, title]) {
    const found = await fetchJson(`${ITUNES_URL}/search?term=${encodeURIComponent(query)}&${store}&entity=album&limit=25`);
    const results = found.results || [];
    seen.push(...results.map(item => `${item.artistName} — ${item.collectionName}`));
    release = pickAlbum(results, album);
    if (release) break;
  }
  if (!release) throw new SourceError('not-found', 'Альбом не найден. Источник вернул: ' + (seen.slice(0, 6).join('; ') || 'ничего'));

  const details = await fetchJson(`${ITUNES_URL}/lookup?id=${release.collectionId}&country=us&entity=song`);
  const tracks = (details.results || []).filter(item => item.wrapperType === 'track' && item.kind === 'song')
    .sort((a, b) => (a.discNumber || 1) - (b.discNumber || 1) || a.trackNumber - b.trackNumber);
  if (!tracks.length) throw new SourceError('not-found', `У найденного альбома нет треков: ${release.artistName} — ${release.collectionName} (${release.collectionId})`);

  const discs = [];
  for (const track of tracks) {
    const index = (track.discNumber || 1) - 1;
    (discs[index] = discs[index] || []).push({ title: track.trackName, length: track.trackTimeMillis });
  }
  const result = discs.filter(Boolean);

  try {
    localStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), discs: result }));
  } catch (error) {
    // хранилище недоступно - работаем без кэша
  }
  return { discs: result, source: 'Apple iTunes' };
}

function renderTracklist(container, discs, source) {
  const nodes = discs.map((tracks, index) => {
    const list = el('ol', { class: 'tracks' }, ...tracks.map(track =>
      el('li', {}, el('div', { class: 'track' },
        el('span', { text: track.title }),
        el('span', { class: 'track-time', text: track.length ? formatTime(track.length) : '' })
      ))
    ));
    return discs.length > 1 ? el('div', {}, el('h3', { text: 'Диск ' + (index + 1) }), list) : list;
  });
  container.replaceChildren(...nodes, el('p', { class: 'source', text: 'Данные: ' + source }));
}

function totalMinutes(discs) {
  const ms = discs.flat().reduce((sum, track) => sum + (track.length || 0), 0);
  return Math.round(ms / 60000);
}

export async function loadTracklist(album, container, lengthCell) {
  container.replaceChildren(el('p', { class: 'status loading', text: 'Загружаем треклист…' }));
  try {
    const { discs, source } = await fetchTracklist(album);
    renderTracklist(container, discs, source);
    const minutes = totalMinutes(discs);
    if (minutes) lengthCell.textContent = 'Около ' + minutes + ' мин.';
  } catch (error) {
    console.warn('Треклист «' + album.title + '» не загружен:', error.message);
    const messages = {
      'not-found': 'Для этого альбома треклист в источнике данных не нашёлся.',
      limit: 'Источник данных временно ограничил число запросов. Подождите минуту и повторите.',
      network: 'Не удалось загрузить треклист. Проверьте подключение к интернету и попробуйте ещё раз.'
    };
    const nodes = [el('p', { class: 'status', text: messages[error.kind] || messages.network })];
    if (error.kind !== 'not-found') {
      const retry = el('button', { type: 'button', text: 'Повторить' });
      retry.addEventListener('click', () => loadTracklist(album, container, lengthCell));
      nodes.push(retry);
    }
    container.replaceChildren(...nodes);
  }
}
