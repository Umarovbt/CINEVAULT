# CINÉVAULT

Личный архив просмотренных фильмов, аниме и сериалов. Интерфейс на React и Vite. Стартовый каталог состоит из 214 произведений: 74 аниме, 134 фильмов и 6 сериалов.

## Локальный запуск

Требуется Node.js 24. Из корня проекта:

```sh
npm ci
npm run dev
npx playwright install chromium
npm test
npm run build
```

Для проверки загрузки настоящих постеров запустите npm test с переменной окружения CHECK_LIVE_POSTERS=1. В обычном CI используется независимый от CDN тест отображения и ошибок.

## Каталог и личные данные

`catalog.json` в корне репозитория содержит каталог для всех браузеров, открывающих сайт. Добавления, оценки, избранное и заметки из интерфейса хранятся в localStorage текущего браузера и адреса сайта. JSON-экспорт переносит каталог и личные данные в другой браузер. Импорт объединяет записи по нормализованному названию, году и типу. Личные поля входящей резервной копии заменяют сохранённые поля совпавшей записи.

Пример входного массива:

```json
[
  {
    "title": "Название",
    "originalTitle": "Original title",
    "year": 2006,
    "type": "anime",
    "format": "TV"
  }
]
```

Значения `type` — `anime`, `movie`, `tv`. Необязательное `originalTitle` помогает сопоставлять переводы. Для аниме необязательный `format` уточняет формат — `TV`, `MOVIE`, `OVA`, `ONA`, `SPECIAL`.

## Подбор постеров

Создайте локальный `.env` по примеру `.env.example` и задайте `TMDB_READ_TOKEN` (API Read Access Token). Токен используется только Node-скриптом и не нужен ни браузеру, ни GitHub Actions.

```sh
npm run posters -- incoming.json catalog.review.json
```

Скрипт ищет фильмы и сериалы в TMDB по разным API-эндпоинтам. Для аниме он читает актуальный выпуск Anime Offline Database и использует ссылки на постеры MyAnimeList. Изображение добавляется при одном совпадении по названию, году и типу после проверки ответа CDN. Если вариант неоднозначен или CDN недоступен, скрипт оставляет карточку без постера, печатает список `needsReview` и возвращает код 2. Просмотрите результат перед заменой `catalog.json`. В браузере ошибки загрузки подписаны «Постер недоступен».

При импорте резервной копии этот скрипт записывает только массив каталога, поэтому заметки, оценки и избранное не попадают в репозиторий вместе с ним. Загрузка списка на опубликованный сайт делает его доступным посетителям этого сайта.

## GitHub Pages

Загрузите проект в корень репозитория с основной веткой `main`. В **Settings → Pages → Build and deployment → Source** выберите **GitHub Actions**. Workflow запускается при каждом push в `main` и вручную. Он устанавливает зависимости, запускает Playwright, собирает приложение и публикует `dist`. Production-сборка Vite использует путь `/CINEVAULT/`, включая регистр имени репозитория.

## Источники

- [TMDB API](https://developer.themoviedb.org/docs/image-basics)
- Для стартового каталога использованы открытые выгрузки TMDB, собранные Asaniczka: [фильмы](https://www.kaggle.com/datasets/asaniczka/tmdb-movies-dataset-2023-930k-movies) и [сериалы](https://www.kaggle.com/datasets/asaniczka/full-tmdb-tv-shows-dataset-2023-150k-shows). Постеры загружаются с CDN TMDB.
- [Anime Offline Database](https://github.com/manami-project/anime-offline-database) · [ODbL v1.0 и DbCL v1.0](https://github.com/manami-project/anime-offline-database/blob/master/LICENSE)
- Логотип TMDB © Travis Bell, использован без изменений. [Исходный файл и лицензия CC BY-SA 4.0](https://commons.wikimedia.org/wiki/File:Tmdb.new.logo.svg)
