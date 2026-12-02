// Общее состояние страницы: заполняется в main.js и api.js, читается всеми модулями
export const appState = {
  albums: [], // каталог с сервера
  user: null, // null, если пользователь не вошёл
  library: new Map() // album_id - { status, rating, note, favorite }
};
