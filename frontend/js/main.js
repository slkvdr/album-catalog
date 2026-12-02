// Точка входа: определяет страницу и запускает нужные модули

import { initAdmin } from './admin.js';
import { initAlbum } from './album.js';
import { api, loadSession } from './api.js';
import { initCabinet } from './cabinet.js';
import { initCatalog } from './catalog.js';
import { initAuthForms, initContactForm } from './forms.js';
import { initHome } from './home.js';
import { initMyList } from './my-list.js';
import { appState } from './state.js';
import { initPasswordToggles, initTabs, initTheme, initToast, updateAuthLink } from './ui.js';
import { byId, showBanner } from './utils.js';

// Запуск: смотрим, какая это страница 

async function start() {
  initTheme();
  await loadSession();
  updateAuthLink();
  initTabs();
  initToast();
  initPasswordToggles();

  if (byId('contact-form')) initContactForm();
  if (byId('login-form')) initAuthForms();

  const needsAlbums = ['featured', 'filters', 'album', 'rows', 'cabinet', 'admin-area'].some(id => byId(id));
  if (!needsAlbums) return;

  try {
    appState.albums = await api('/albums');
  } catch (error) {
    showBanner(error.message);
    return;
  }

  if (byId('featured')) initHome();
  if (byId('filters')) initCatalog();
  if (byId('album')) initAlbum();
  if (byId('rows')) initMyList();
  if (byId('cabinet')) initCabinet();
  if (byId('admin-area')) initAdmin();
}

start();
