import {test,expect} from '@playwright/test';
import catalog from '../catalog.json' with {type:'json'};

test('real CDN images decode in Chromium',async ({page}) => {
  test.skip(process.env.CHECK_LIVE_POSTERS !== '1','External CDNs are checked on demand.');
  const examples = [
    'https://image.tmdb.org/t/p/w500/1E5baAaEse26fej7uHcjOgEE2t2.jpg',
    'https://cdn.myanimelist.net/images/anime/1079/138100.jpg',
  ];
  const urls = [...new Set([...examples,...catalog.map(entry => entry.poster?.url).filter(Boolean)])];
  test.setTimeout(Math.max(30000,urls.length*4000));
  await page.goto('/');
  for (let offset = 0; offset < urls.length; offset += 6) {
    const results = await page.evaluate(async sources => Promise.all(sources.map(async source => {
      const image = new Image();
      image.src = source;
      try {
        await Promise.race([image.decode(),new Promise((_,reject) => setTimeout(reject,12000))]);
        return image.naturalWidth > 0 ? null : source;
      } catch {
        return source;
      }
    })),urls.slice(offset,offset+6));
    expect.soft(results.filter(Boolean)).toEqual([]);
  }
});
