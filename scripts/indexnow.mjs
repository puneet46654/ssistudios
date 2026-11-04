// Notify Bing / Yahoo / DuckDuckGo / Yandex (IndexNow) about every URL in the live sitemap.
// Usage:  node scripts/indexnow.mjs https://ssistudios.vercel.app
const KEY = '7165682808f582ca9e7338fb2b37d01a'; // must match public/7165682808f582ca9e7338fb2b37d01a.txt
const site = (process.argv[2] || process.env.SITE_URL || '').replace(/\/+$/, '');
if (!site.startsWith('https://')) {
  console.error('Pass the live site URL, e.g. node scripts/indexnow.mjs https://ssistudios.vercel.app');
  process.exit(1);
}
const keyRes = await fetch(`${site}/${KEY}.txt`);
if (!keyRes.ok || (await keyRes.text()).trim() !== KEY) {
  console.error('Key file is not live yet — deploy first, then re-run.');
  process.exit(1);
}
const xml = await (await fetch(`${site}/sitemap.xml`)).text();
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(site).host, key: KEY, keyLocation: `${site}/${KEY}.txt`, urlList }),
});
console.log(`IndexNow: submitted ${urlList.length} URLs -> HTTP ${res.status}`, res.status < 300 ? 'OK' : await res.text());
