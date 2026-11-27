import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import catalog from '../catalog.json' with {type:'json'};

const poster = 'https://image.tmdb.org/t/p/w500/1E5baAaEse26fej7uHcjOgEE2t2.jpg';
const fixture = [
  {title:'Леон',originalTitle:'Léon',type:'movie',year:1994,poster:{source:'TMDB',id:101,url:poster}},
  {title:'Унесённые призраками',type:'anime',year:2001},
  {title:'Тьма',type:'tv',year:2017},
];
const attach = (page,data) => page.getByLabel('Файл JSON').setInputFiles({
  name:'catalog.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data)),
});

test('search, filters, modal, persistence and JSON round trip', async ({page}) => {
  await page.goto('/');
  await attach(page,fixture);
  await expect(page.locator('.card')).toHaveCount(catalog.length + 3);
  await page.getByLabel('Поиск',{exact:true}).fill('léON');
  await expect(page.locator('.card')).toHaveCount(1);
  await page.getByRole('button',{name:'Открыть Леон'}).click();
  const modal = page.getByRole('dialog',{name:'Леон'});
  await expect(modal).toBeVisible();
  await modal.getByRole('button',{name:'Оценка 4 из 5'}).click();
  await modal.getByRole('button',{name:'В избранное'}).click();
  await modal.getByLabel('Заметка').fill('Пересмотреть');
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await page.reload();
  await page.getByRole('navigation').getByRole('button',{name:'Избранное'}).click();
  await expect(page.locator('.card')).toHaveCount(1);
  await page.getByRole('button',{name:'Открыть Леон'}).click();
  await expect(modal.getByLabel('Заметка')).toHaveValue('Пересмотреть');
  await expect(modal.getByRole('button',{name:'Оценка 4 из 5'})).toHaveAttribute('aria-pressed','true');
  await modal.getByRole('button',{name:'Закрыть'}).click();
  await page.getByLabel('Фильтр по оценке').selectOption('5');
  await expect(page.locator('.card')).toHaveCount(0);
  await page.getByRole('button',{name:'Сбросить фильтры'}).click();
  await page.getByLabel('Тип произведения').selectOption('anime');
  await page.getByLabel('Поиск',{exact:true}).fill('Унесённые призраками');
  await expect(page.locator('.card')).toHaveCount(1);
  await page.getByLabel('Год',{exact:true}).selectOption('2017');
  await expect(page.locator('.card')).toHaveCount(0);
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button',{name:'Экспорт',exact:true}).click();
  const download = await downloadEvent;
  const exported = JSON.parse(await readFile(await download.path(),'utf8'));
  expect(exported.entries).toHaveLength(catalog.length + 3);
  expect(Object.values(exported.personal)[0]).toEqual({favorite:true,rating:4,note:'Пересмотреть'});
  const fresh = await page.context().browser().newContext();
  try {
    const tab = await fresh.newPage();
    await tab.goto(page.url());
    await attach(tab,exported);
    await tab.getByRole('button',{name:'Открыть Леон'}).click();
    await expect(tab.getByLabel('Заметка')).toHaveValue('Пересмотреть');
  } finally {
    await fresh.close();
  }
});

test('mobile add, duplicate handling and malformed import',async ({page}) => {
  await page.setViewportSize({width:375,height:812});
  await page.goto('/');
  await page.getByRole('button',{name:'Добавить',exact:true}).click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Название',{exact:true}).fill('Тьма');
  await modal.getByLabel('Год').fill('2017');
  await modal.getByLabel('Тип').selectOption('tv');
  await modal.getByRole('button',{name:'Добавить в библиотеку'}).click();
  await expect(modal.getByRole('heading',{name:'Тьма'})).toBeVisible();
  await modal.getByRole('button',{name:'Закрыть'}).click();
  await attach(page,[fixture[2],fixture[2]]);
  await expect(page.getByRole('button',{name:'Открыть Тьма'})).toHaveCount(1);
  await attach(page,[{title:'Неверная запись'}]);
  await expect(page.getByRole('status')).toContainText('название, год и тип');
  await expect(page.getByRole('button',{name:'Открыть Тьма'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('poster loads and a broken or missing poster is clearly labelled',async ({page}) => {
  // This transparent PNG isolates the UI test from provider outages.
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP3cAAAAASUVORK5CYII=','base64');
  await page.route(poster,route => route.fulfill({status:200,contentType:'image/png',body:pixel}));
  await page.goto('/');
  await attach(page,fixture);
  await page.getByLabel('Поиск',{exact:true}).fill('Леон');
  const image = page.getByRole('img',{name:'Постер «Леон»'});
  await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await page.unroute(poster);
  await page.route(poster,route => route.abort());
  await page.reload();
  await page.getByLabel('Поиск',{exact:true}).fill('Леон');
  await expect(page.locator('.card').getByText('Постер недоступен')).toHaveCount(1);
  await page.getByRole('button',{name:'Открыть Леон'}).click();
  await expect(page.getByRole('dialog').getByText('Постер недоступен')).toBeVisible();
});
