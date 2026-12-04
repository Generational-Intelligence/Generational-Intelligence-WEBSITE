import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const routes=['/','/company-information','/privacy','/terms'];
test('all public pages have static content, unique metadata and safe canonical URLs',async()=>{
  const titles=new Set();
  for(const route of routes){
    const html=await readFile(path.join(root,'dist/public',route.slice(1),'index.html'),'utf8');
    const title=html.match(/<title>(.*?)<\/title>/)?.[1];
    assert.ok(title); titles.add(title);
    assert.match(html,new RegExp(`rel="canonical" href="https://www.generational-intelligence.com${route}"`));
    assert.equal((html.match(/<h1[ >]/g)||[]).length,1);
    assert.match(html,/<main/);assert.match(html,/CRO 797252|797252/);
    assert.match(html,/http-equiv="Content-Security-Policy"/);
    assert.match(html,/og:image/); assert.doesNotMatch(html,/pre-publication draft|registered-office details are pending/i);
  }
  assert.equal(titles.size,4);
});
test('portfolio contains four honest product cards, authentic local paths and descriptive safe links',async()=>{
 const html=(await readFile(path.join(root,'dist/public/index.html'),'utf8')).replace(/<!-- -->/g,'');
 assert.equal((html.match(/data-testid="card-project-/g)||[]).length,4);
 for(const slug of ['angaro','gatherwell','carma','hidden-gems'])assert.match(html,new RegExp('card-project-'+slug));
 for(const file of ['gi-triskelion-original.png','angaro-original.png','gatherwell-original.png','carma-white.svg','hidden-gems.svg'])
   await access(path.join(root,'public/brand-assets',file));
 assert.match(html,/Visit Angaro website/);assert.match(html,/Visit GatherWell website/);assert.match(html,/Visit CARMA website/);
 assert.match(html,/Hidden Gems website coming soon/);assert.match(html,/intended future marketplace/);
 assert.equal((html.match(/<form[ >]/g)||[]).length,1);
 assert.match(html,/href="\/company-information"/);
});
test('real sitemap and robots cover only the public corporate routes',async()=>{
 const xml=await readFile(path.join(root,'dist/public/sitemap.xml'),'utf8');
 assert.match(xml,/<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
 assert.equal((xml.match(/<loc>/g)||[]).length,4);
 for(const route of routes)assert.ok(xml.includes('https://www.generational-intelligence.com'+route+'</loc>'));
 const robots=await readFile(path.join(root,'dist/public/robots.txt'),'utf8');
 assert.match(robots,/Sitemap: https:\/\/www.generational-intelligence.com\/sitemap.xml/);
});
