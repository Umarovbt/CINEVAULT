import {readFile, writeFile, rename} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {readImport, normalize, posterUrl, keyOf} from '../src/library.js';

const [input = 'catalog.json', output = 'catalog.json'] = process.argv.slice(2);
const token = process.env.TMDB_READ_TOKEN;
const {entries} = readImport(JSON.parse((await readFile(input,'utf8')).replace(/^\uFEFF/,'')));
if (new Set(entries.map(keyOf)).size !== entries.length) throw new Error('Во входном каталоге есть дубликаты.');
let animeDatabase;
const issues = [];
const animeFormats = new Set(['TV','MOVIE','SPECIAL','OVA','ONA']);

async function request(url, options) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(url,{...options,signal:AbortSignal.timeout(15000)});
    if (response.ok) return response;
    if ((response.status === 429 || response.status >= 500) && attempt < 2) {
      const header = response.headers.get('retry-after');
      const seconds = header && (/^\d+$/.test(header) ? Number(header) : (Date.parse(header)-Date.now())/1000);
      await delay(Math.max(2**attempt, Math.min(120, Number(seconds) || 0))*1000);
      continue;
    }
    throw new Error(new URL(url).hostname+' · HTTP '+response.status);
  }
}

async function animeCandidates(entry, expected) {
  if (!animeDatabase) {
    const url = 'https://github.com/manami-project/anime-offline-database/releases/latest/download/anime-offline-database-minified.json';
    animeDatabase = request(url).then(response => response.json()).then(dataset => dataset.data);
  }
  const data = await animeDatabase;
  return data.filter(item => item.animeSeason?.year === entry.year && animeFormats.has(item.type)
    && (!entry.format || entry.format.toUpperCase() === item.type)
    && [item.title,...item.synonyms].some(title => expected.has(normalize(title)))).map(item => {
      const sourceUrl = item.sources.find(url => /^https:\/\/myanimelist\.net\/anime\/\d+\/?$/.test(url));
      return {
        id:sourceUrl && Number(sourceUrl.match(/\d+/)[0]), year:item.animeSeason.year,
        titles:[item.title,...item.synonyms], url:item.picture, source:'MyAnimeList',
      };
    });
}
async function tmdbCandidates(term, entry) {
  if (!token) throw new Error('Добавьте TMDB_READ_TOKEN в локальный .env.');
  const movie = entry.type === 'movie';
  const candidates = [];
  for (const language of ['ru-RU','en-US']) {
    const url = new URL('https://api.themoviedb.org/3/search/'+entry.type);
    url.search = new URLSearchParams({query:term,language,[movie ? 'primary_release_year' : 'first_air_date_year']:entry.year});
    for (let page = 1; ; page++) {
      url.searchParams.set('page',page);
      const response = await request(url.href,{headers:{Authorization:'Bearer '+token}});
      const data = await response.json();
      for (const item of data.results) candidates.push({
        id:item.id, year:Number((movie ? item.release_date : item.first_air_date)?.slice(0,4)),
        titles:movie ? [item.title,item.original_title] : [item.name,item.original_name],
        url:item.poster_path && 'https://image.tmdb.org/t/p/w500'+item.poster_path, source:'TMDB',
      });
      if (page >= data.total_pages) break;
      if (page >= 10) throw new Error('Слишком много результатов TMDB для однозначного выбора.');
    }
  }
  return candidates;
}

for (const entry of entries) {
  delete entry.poster;
  const terms = [...new Set([entry.title,entry.originalTitle].filter(Boolean))];
  const expected = new Set(terms.map(normalize));
  try {
    const matches = new Map();
    for (const term of entry.type === 'anime' ? [null] : terms) {
      const candidates = await (entry.type === 'anime' ? animeCandidates(entry,expected) : tmdbCandidates(term,entry));
      for (const item of candidates) {
        if (item.year !== entry.year || !item.titles.some(title => title && expected.has(normalize(title)))) continue;
        if (!matches.has(item.id) || item.url) matches.set(item.id,item);
      }
    }
    if (matches.size !== 1) throw new Error(matches.size
      ? 'Нужно выбрать из нескольких совпадений: '+[...matches.keys()].join(', ')
      : 'Совпадение по названию, году и типу не найдено.');
    const {id,url,source} = matches.values().next().value;
    const poster = {id,url,source};
    if (!Number.isSafeInteger(id) || !posterUrl({...entry,poster})) throw new Error('У найденной карточки нет подходящего постера.');
    const image = await request(url,{method:'HEAD'});
    if (!/^image\/(?:jpeg|png|webp)\b/i.test(image.headers.get('content-type') || '')) throw new Error('CDN не вернул изображение.');
    entry.poster = poster;
  } catch (error) {
    issues.push({title:entry.title,year:entry.year,type:entry.type,reason:error.message});
  }
}
const temporary = output+'.tmp';
await writeFile(temporary,JSON.stringify(entries,null,2)+'\n');
await rename(temporary,output);
console.log(JSON.stringify({entries:entries.length,matched:entries.length-issues.length,needsReview:issues},null,2));
if (issues.length) process.exitCode = 2;
