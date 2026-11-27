export const types = {movie:'Фильмы', anime:'Аниме', tv:'Сериалы'};
export const labels = {movie:'Фильм', anime:'Аниме', tv:'Сериал'};
export const normalize = value => value.normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const keyOf = ({title, year, type}) => JSON.stringify([normalize(title), year, type]);

export function posterUrl(entry) {
  const poster = entry.poster;
  if (!poster || typeof poster.url !== 'string') return '';
  if (entry.type !== 'anime' && poster.source === 'TMDB' &&
    /^https:\/\/image\.tmdb\.org\/t\/p\/w500\/[\w.-]+\.(jpg|png|webp)$/i.test(poster.url)) return poster.url;
  if (entry.type === 'anime' && poster.source === 'MyAnimeList' &&
    /^https:\/\/cdn\.myanimelist\.net\/images\/anime\/\d+\/\d+\.(jpg|jpeg|png|webp)$/i.test(poster.url)) return poster.url;
  return '';
}

export function readEntry(value) {
  if (!value || typeof value.title !== 'string' || !normalize(value.title) || !Object.hasOwn(types, value.type) ||
      !Number.isInteger(value.year) || value.year < 1870 || value.year > 2100) throw new Error('У каждой записи должны быть название, год и тип.');
  const entry = { title:value.title.trim(), year:value.year, type:value.type };
  for (const field of ['originalTitle','description','format']) {
    if (typeof value[field] === 'string' && value[field].trim()) entry[field] = value[field].trim();
  }
  if (posterUrl(value) && Number.isSafeInteger(value.poster.id) && value.poster.id > 0) {
    entry.poster = {source:value.poster.source, url:value.poster.url, id:value.poster.id};
  }
  return entry;
}

export function mergeEntries(...lists) {
  const entries = new Map();
  for (const list of lists) for (const entry of list) {
    const key = keyOf(entry);
    entries.set(key, {...entries.get(key), ...entry});
  }
  return [...entries.values()];
}

export function readImport(data) {
  if (!Array.isArray(data) && (data?.version !== 1 || !Array.isArray(data.entries))) {
    throw new Error('Ожидается массив каталога или резервная копия CINÉVAULT версии 1.');
  }
  const entries = (Array.isArray(data) ? data : data.entries).map(readEntry);
  const personal = Object.create(null);
  for (const entry of entries) {
    const key = keyOf(entry);
    const value = data.personal?.[key];
    if (!value || typeof value !== 'object') continue;
    personal[key] = {
      favorite: value.favorite === true,
      rating: Number.isInteger(value.rating) && value.rating >= 1 && value.rating <= 5 ? value.rating : 0,
      note: typeof value.note === 'string' ? value.note.slice(0,4000) : '',
    };
  }
  return {entries, personal};
}

export function sourceLink({type, poster}) {
  return poster?.source === 'TMDB' ? 'https://www.themoviedb.org/'+ type+'/'+poster.id :
    poster?.source === 'MyAnimeList' ? 'https://myanimelist.net/anime/'+poster.id : '';
}
