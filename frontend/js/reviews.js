// Оценки и рецензии на странице альбома

import { api } from './api.js';
import { setupForm, showFieldError } from './forms.js';
import { appState } from './state.js';
import { showToast } from './ui.js';
import { byId, el, formatRating, pluralize } from './utils.js';

// оценки и рецензии: сводка, ваша оценка и рецензии в одном блоке

export function initReviews(album) {
  const list = byId('review-list');
  const form = byId('review-form');
  const text = byId('review-text');
  const openButton = byId('review-open');
  const path = `/albums/${album.id}/review`;
  const summary = { rating: album.rating, votes: album.votes, reviews: album.review_count, distribution: null };
  const starsText = rating => '★'.repeat(rating) + '☆'.repeat(5 - rating);
  let myReview = null;

  // Строка под оценкой в шапке и сводка в блоке «Оценки и рецензии» всегда показывают одни и те же данные
  function renderSummary() {
    const rounded = Math.round(summary.rating);
    for (const id of ['album-stars', 'summary-stars']) {
      byId(id).textContent = starsText(rounded);
      byId(id).setAttribute('aria-label', `${rounded} из 5`);
    }
    byId('album-rating').textContent = formatRating(summary.rating);
    byId('summary-rating').textContent = formatRating(summary.rating);

    const source = summary.votes
      ? `Средняя по ${summary.votes} ${pluralize(summary.votes, ['оценке', 'оценкам', 'оценкам'])} слушателей`
      : 'Стартовая оценка, оценок слушателей пока нет';
    byId('rating-source').textContent =
      `${source} · ${summary.reviews} ${pluralize(summary.reviews, ['рецензия', 'рецензии', 'рецензий'])}`;
    byId('summary-caption').textContent = source;

    const distribution = summary.distribution || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const max = Math.max(1, ...Object.values(distribution));
    byId('rating-bars').replaceChildren(...[5, 4, 3, 2, 1].map(stars => {
      const fill = el('span', { class: 'bar-fill' });
      fill.style.width = (distribution[stars] / max * 100) + '%';
      return el('li', {}, el('span', { text: stars + ' ★' }), el('span', { class: 'bar' }, fill),
        el('span', { text: String(distribution[stars]) }));
    }));
  }

  async function loadSummary() {
    try {
      const data = await api(`/albums/${album.id}/ratings`);
      Object.assign(summary, { rating: data.rating, votes: data.votes, distribution: data.distribution });
    } catch (error) {
      // остаются данные из каталога, страница работает
    }
    renderSummary();
  }

  // Форма видна, только пока пишешь или правишь рецензию; иначе есть кнопка «Написать рецензию»
  function showForm(show) {
    form.hidden = !show;
    openButton.hidden = show || !appState.user || Boolean(myReview);
    if (show) text.focus();
  }

  async function removeReview(review) {
    try {
      await api(path, { method: 'DELETE' });
      await loadReviews();
      showToast('Рецензия удалена', {
        label: 'Отменить',
        run: async () => {
          await api(path, { method: 'PUT', body: { text: review.text } });
          await loadReviews();
        }
      });
    } catch (error) {
      showToast(error.message);
    }
  }

  function createReview(review) {
    const date = new Date(review.updated_at.replace(' ', 'T') + 'Z')
      .toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    const meta = el('p', { class: 'review-meta' }, el('strong', { text: review.author }));
    if (review.rating) {
      const stars = el('span', { class: 'stars', role: 'img', 'aria-label': `оценка ${review.rating} из 5`, text: starsText(review.rating) });
      meta.append(' · ', stars);
    }
    meta.append(' · ' + date + (review.mine ? ' · ваша рецензия' : ''));
    const item = el('li', { class: (review.mine ? 'review mine' : 'review') + (review.hidden ? ' is-hidden' : '') }, meta, el('p', { text: review.text }));
    if (review.hidden) {
      item.append(el('p', { class: 'review-hidden-note', text: 'Администратор скрыл эту рецензию: её видите только вы.' }));
    }

    if (review.mine) {
      const edit = el('button', { type: 'button', class: 'link-button', text: 'Изменить' });
      const remove = el('button', { type: 'button', class: 'link-button', text: 'Удалить' });
      edit.addEventListener('click', () => {
        text.value = review.text;
        showForm(true);
      });
      remove.addEventListener('click', () => removeReview(review));
      item.append(el('div', { class: 'review-actions' }, edit, remove));
    }
    return item;
  }

  async function loadReviews() {
    let reviews;
    try {
      reviews = await api(`/albums/${album.id}/reviews`);
    } catch (error) {
      list.replaceChildren(el('li', { class: 'status', text: 'Не удалось загрузить рецензии.' }));
      return;
    }
    myReview = reviews.find(review => review.mine) || null;
    summary.reviews = reviews.filter(review => !review.hidden).length;  // скрытые в счётчик не входят
    renderSummary();

    list.replaceChildren(...(reviews.length
      ? reviews.map(createReview)
      : [el('li', { class: 'status', text: 'Рецензий пока нет. Станьте первым.' })]));
    byId('review-save').textContent = myReview ? 'Сохранить' : 'Опубликовать';
    if (form.hidden) showForm(false);
  }

  if (appState.user) {
    openButton.addEventListener('click', () => {
      text.value = '';
      showForm(true);
    });
    byId('review-cancel').addEventListener('click', () => {
      text.value = '';
      showFieldError(text, '');
      showForm(false);
    });
    setupForm(form, { text: value => value.trim().length < 10 ? 'Рецензия — не короче 10 символов.' : '' }, async values => {
      const wasEdit = Boolean(myReview);
      await api(path, { method: 'PUT', body: { text: values.text } });
      showForm(false);
      await loadReviews();
      showToast(wasEdit ? 'Рецензия обновлена' : 'Рецензия опубликована');
    });
  } else {
    byId('review-login').hidden = false;
  }

  renderSummary();
  loadSummary();
  loadReviews();
  return { refreshSummary: loadSummary };
}
