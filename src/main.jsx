import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Film, Clapperboard, Tv, Sparkles, Library, Plus, Heart, Search, Download, Upload, Star, X, ImageOff, ArrowDownUp} from 'lucide-react';
import catalog from '../catalog.json';
import {types, labels, normalize, keyOf, posterUrl, readEntry, mergeEntries, readImport, sourceLink} from './library';
import './style.css';

const icons = {movie:Clapperboard, anime:Sparkles, tv:Tv};
const storageKey = 'cinevault.library.v1';
const baseline = catalog.map(readEntry);
const planned = {anime:74, movie:134, tv:6};

function readLocal() {
  try {
    return readImport(JSON.parse(localStorage.getItem(storageKey) || '[]'));
  } catch {
    return {entries:[], personal:{}};
  }
}

function Poster({entry, eager = false}) {
  const url = posterUrl(entry);
  const [failed, setFailed] = useState('');
  return url && failed !== url
    ? <img src={url} alt={'Постер «'+entry.title+'»'} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(url)}/>
    : <div className="unavailable"><ImageOff size={25}/><span>Постер недоступен</span></div>;
}

function Modal({title, close, children}) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return <dialog ref={ref} aria-labelledby="modal-title" onCancel={close}
    onClick={event => {if (event.target === event.currentTarget) {
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
    }}}>
    <header className="dialog-head"><h2 id="modal-title">{title}</h2><button className="icon" aria-label="Закрыть" onClick={close}><X/></button></header>
    {children}
  </dialog>;
}

function App() {
  const [local, setLocal] = useState(readLocal);
  const [group, setGroup] = useState('all');
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('');
  const [rating, setRating] = useState('');
  const [sort, setSort] = useState('title');
  const [modal, setModal] = useState(null);
  const [status, setStatus] = useState('');
  const [storageError, setStorageError] = useState(false);
  const file = useRef();
  const search = useRef();
  const entries = mergeEntries(baseline, local.entries);
  const counts = Object.fromEntries(Object.keys(types).map(type => [type, entries.filter(entry => entry.type === type).length]));
  const favorites = entries.filter(entry => local.personal[keyOf(entry)]?.favorite).length;
  const active = modal?.entry;
  const details = active ? local.personal[keyOf(active)] || {} : {};
  const years = [...new Set(entries.map(entry => entry.year))].sort((a,b) => b-a);
  const needle = normalize(query);
  const visible = entries.filter(entry => {
    const personal = local.personal[keyOf(entry)];
    return (group === 'all' || group === entry.type || (group === 'favorites' && personal?.favorite))
      && (!needle || [entry.title, entry.originalTitle || ''].some(title => normalize(title).includes(needle)))
      && (!year || entry.year === Number(year))
      && (!rating || (personal?.rating || 0) === Number(rating));
  }).sort((a,b) => {
    if (sort === 'newest' && a.year !== b.year) return b.year-a.year;
    if (sort === 'rated') {
      const difference = (local.personal[keyOf(b)]?.rating || 0)-(local.personal[keyOf(a)]?.rating || 0);
      if (difference) return difference;
    }
    return a.title.localeCompare(b.title, 'ru');
  });

  useEffect(() => {
    function focusSearch(event) {
      if (event.key === '/' && !event.target.matches('input, textarea, select, [contenteditable]') && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        search.current.focus();
      }
    }
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  function save(next) {
    setLocal(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify({version:1,...next}));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function update(entry, patch) {
    const key = keyOf(entry);
    const localEntries = mergeEntries(local.entries, [baseline.some(item => keyOf(item) === key) ? readEntry({title:entry.title,year:entry.year,type:entry.type}) : entry]);
    save({entries:localEntries, personal:{...local.personal,[key]:{...local.personal[key],...patch}}});
  }

  function reset(nextGroup = 'all') {
    setGroup(nextGroup);
    setQuery('');
    setYear('');
    setRating('');
  }

  async function importFile(event) {
    const selected = event.target.files[0];
    event.target.value = '';
    if (!selected) return;
    try {
      const imported = readImport(JSON.parse((await selected.text()).replace(/^\uFEFF/, '')));
      save({entries:mergeEntries(local.entries, imported.entries), personal:{...local.personal,...imported.personal}});
      reset();
      setStatus('Импорт завершён. Записей в файле: '+mergeEntries(imported.entries).length+'.');
    } catch (error) {
      setStatus(error instanceof SyntaxError ? 'Файл содержит некорректный JSON.' : error.message);
    }
  }

  function exportFile() {
    const blob = new Blob([JSON.stringify({version:1,entries,personal:local.personal},null,2)], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cinevault-backup.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('Резервная копия подготовлена.');
  }

  function add(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const entry = readEntry({...data,year:Number(data.year)});
      if (entries.some(item => keyOf(item) === keyOf(entry))) throw new Error('Это произведение уже есть в библиотеке.');
      save({...local,entries:mergeEntries(local.entries,[entry])});
      reset();
      setModal({entry});
      setStatus('Произведение добавлено.');
    } catch (error) {
      setModal({add:true,error:error.message});
    }
  }

  return <>
    <header className="top"><div className="shell top-inner">
      <button className="brand" onClick={() => reset()}><span className="brand-icon"><Film size={19}/></span>CINÉ<span>VAULT</span></button>
      <nav aria-label="Разделы библиотеки">
        <button aria-current={group === 'all' ? 'page' : undefined} onClick={() => reset()}><Library size={15}/> Библиотека</button>
        <button aria-current={group === 'favorites' ? 'page' : undefined} onClick={() => reset('favorites')}><Heart size={15}/> Избранное</button>
      </nav>
      <button className="primary add-top" onClick={() => setModal({add:true})}><Plus size={17}/> <span>Добавить</span></button>
    </div></header>
    <main className="shell">
      <section className="hero" aria-labelledby="hero-title">
        <div className="film-art" aria-hidden="true">{[0,1,2].map(item => <div className="strip" key={item}><i/><i/><i/><i/></div>)}</div>
        <div className="hero-content">
          <div className="eyebrow"><span/> ЛИЧНЫЙ КИНОАРХИВ</div>
          <h1 id="hero-title">Моя библиотека<span>.</span></h1>
          <p>Фильмы, аниме и сериалы, которые вы посмотрели.<br className="desktop"/> Сохраняйте оценки и впечатления в одном месте.</p>
          <div className="hero-actions">
            <button className="primary" onClick={() => file.current.click()}><Upload size={16}/> Импорт JSON</button>
            <button className="secondary" onClick={exportFile}><Download size={16}/> Экспорт</button>
          </div>
        </div>
        <div className="hero-count" aria-label={entries.length+' в библиотеке'}><strong>{entries.length}</strong><span>В БИБЛИОТЕКЕ</span></div>
      </section>
      <input ref={file} className="sr-only" tabIndex={-1} type="file" accept=".json,application/json" aria-label="Файл JSON" onChange={importFile}/>
      {(status || storageError) && <div role="status" className="status">
        <span>{storageError ? 'Браузер не сохранил изменения. Экспортируйте копию перед закрытием страницы.' : status}</span>
        {!storageError && <button className="icon" aria-label="Скрыть сообщение" onClick={() => setStatus('')}><X size={16}/></button>}
      </div>}
      <section className="collections" aria-labelledby="collections-title">
        <h2 id="collections-title">Коллекции</h2>
        <div className="collection-grid">
          {[...['movie','anime','tv'].map(type => [type,types[type],icons[type],counts[type]]),['favorites','Избранное',Heart,favorites]].map(([id,label,Icon,count]) =>
            <button key={id} className={'collection '+id} aria-pressed={group === id} onClick={() => reset(group === id ? 'all' : id)}>
              <span className="collection-icon"><Icon size={20}/></span><span>{label}</span><strong>{count}</strong>
            </button>)}
        </div>
      </section>
      <section className="catalog" aria-labelledby="catalog-title">
        <div className="catalog-title"><h2 id="catalog-title">{group === 'all' ? 'Весь каталог' : types[group] || 'Избранное'}</h2><span>{visible.length}</span></div>
        <div className="tools">
          <label className="search"><Search size={17}/><input ref={search} aria-label="Поиск" placeholder="Поиск по названию" value={query} onChange={event => setQuery(event.target.value)}/>{query ? <button className="icon" aria-label="Очистить поиск" onClick={() => setQuery('')}><X size={15}/></button> : <kbd>/</kbd>}</label>
          <select aria-label="Тип произведения" value={group} onChange={event => setGroup(event.target.value)}><option value="all">Все типы</option>{Object.entries(types).map(([id,label]) => <option key={id} value={id}>{label}</option>)}<option value="favorites">Избранное</option></select>
          <select aria-label="Год" value={year} onChange={event => setYear(event.target.value)}><option value="">Все годы</option>{years.map(item => <option key={item}>{item}</option>)}</select>
          <select aria-label="Фильтр по оценке" value={rating} onChange={event => setRating(event.target.value)}><option value="">Все оценки</option><option value="0">Без оценки</option>{[5,4,3,2,1].map(item => <option key={item} value={item}>{item} / 5</option>)}</select>
          <label className="sort"><ArrowDownUp size={15}/><select aria-label="Сортировка" value={sort} onChange={event => setSort(event.target.value)}><option value="title">По названию</option><option value="newest">Сначала новые</option><option value="rated">По оценке</option></select></label>
        </div>
        {visible.length ? <div className="poster-grid">{visible.map(entry => {
          const personal = local.personal[keyOf(entry)];
          return <article key={keyOf(entry)} className="card">
            <button className="card-open" onClick={() => setModal({entry})} aria-label={'Открыть '+entry.title}>
              <div className="poster"><Poster entry={entry}/></div>
              <div className="card-text"><h3>{entry.title}</h3><p>{entry.year} · {labels[entry.type]} {personal?.rating ? <span>★ {personal.rating}</span> : null}</p></div>
            </button>
            <button className="favorite" aria-label={'Избранное: '+entry.title} aria-pressed={Boolean(personal?.favorite)} onClick={() => update(entry,{favorite:!personal?.favorite})}><Heart size={17} fill={personal?.favorite ? 'currentColor' : 'none'}/></button>
          </article>;
        })}</div> : <div className="empty">
          <div className="empty-icon"><Library size={25}/></div>
          <h3>{!entries.length ? 'Коллекция пока пуста' : 'Здесь пока ничего нет'}</h3>
          <p>{!entries.length ? 'Импортируйте список или добавьте первое произведение.' : 'Измените параметры поиска или сбросьте фильтры.'}</p>
          {!entries.length ? <><button className="secondary" onClick={() => file.current.click()}><Upload size={15}/> Импортировать список</button><small>Ожидаемый список · {planned.anime} аниме · {planned.movie} фильма · {planned.tv} сериалов</small></> :
            <button className="secondary" onClick={() => reset()}>Сбросить фильтры</button>}
        </div>}
      </section>
    </main>
    <footer className="shell footer"><span>CINÉVAULT</span><details><summary>Источники постеров</summary><p><a href="https://www.themoviedb.org"><img width="55" alt="TMDB" src={import.meta.env.BASE_URL + "tmdb.svg"}/></a> <a href="https://github.com/manami-project/anime-offline-database">Anime Offline Database</a> · MyAnimeList. This product uses the TMDB API but is not endorsed or certified by TMDB.</p></details></footer>
    {modal && <Modal title={active?.title || 'Добавить произведение'} close={() => setModal(null)}>
      {active ? <div className="detail">
        <div className="poster"><Poster entry={active} eager/></div>
        <div className="detail-info">
          <p className="meta">{active.year} · {labels[active.type]}</p>
          {active.originalTitle && <p>{active.originalTitle}</p>}
          {active.description && <p>{active.description}</p>}
          {sourceLink(active) && <a href={sourceLink(active)} target="_blank" rel="noreferrer">Карточка в {active.poster.source}</a>}
          <button className="secondary" aria-pressed={Boolean(details.favorite)} onClick={() => update(active,{favorite:!details.favorite})}><Heart size={17} fill={details.favorite ? 'currentColor' : 'none'}/>{details.favorite ? 'В избранном' : 'В избранное'}</button>
          <fieldset><legend>Моя оценка</legend><div className="stars">
            {[1,2,3,4,5].map(value => <button key={value} className="icon" aria-pressed={details.rating === value} title={details.rating === value ? 'Снять оценку' : undefined} aria-label={'Оценка '+value+' из 5'} onClick={() => update(active,{rating:details.rating === value ? 0 : value})}><Star size={23} fill={value <= details.rating ? 'currentColor' : 'none'}/></button>)}
          </div></fieldset>
          <label>Заметка<textarea rows="4" maxLength={4000} value={details.note || ''} onChange={event => update(active,{note:event.target.value})} placeholder="Ваши впечатления"/></label>
        </div>
      </div> : <form onSubmit={add} className="add-form">
        <label>Название<input name="title" required maxLength={240} autoFocus/></label>
        <label>Оригинальное название<input name="originalTitle" maxLength={240}/></label>
        <div className="form-row"><label>Год<input name="year" type="number" required min="1870" max="2100"/></label>
        <label>Тип<select name="type" defaultValue={Object.hasOwn(types,group) ? group : 'movie'}>{Object.entries(labels).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label></div>
        {modal.error && <p role="alert">{modal.error}</p>}
        <button type="submit" className="primary"><Plus size={17}/> Добавить в библиотеку</button>
      </form>}
    </Modal>}
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
