import { build } from 'esbuild';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync, brotliCompressSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist/public');
const bundle = path.join(root, 'node_modules/.cache/gi-prerender.mjs');
const manifest = JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
await mkdir(path.dirname(bundle), {recursive:true});
await build({
  entryPoints:[path.join(root,'src/entry-server.tsx')], outfile:bundle,
  bundle:true, platform:'node', format:'esm', target:'node22',
  external:Object.keys(manifest.devDependencies).filter(name=>!name.startsWith('@workspace/')),
  alias:{'@':path.join(root,'src')}, jsx:'automatic',
  define:{'import.meta.env.BASE_URL':JSON.stringify(process.env.BASE_PATH || '/'),'import.meta.env.PROD':'true'},
});
try {
  const {renderPage,pageMetadata,metadataFor,socialImage} = await import(pathToFileURL(bundle).href);
  const shell = await readFile(path.join(output,'index.html'),'utf8');
  const escape = value => value.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  // Meta CSP supports document directives. Framing/nosniff still require hosting HTTP headers.
  const csp = "default-src 'self'; script-src 'self' https://replit.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
  for (const route of Object.keys(pageMetadata)) {
    const data = metadataFor(route);
    let html = shell.replace(/<title>[\s\S]*?<\/title>/,`<title>${escape(data.title)}</title>`);
    html = html.replace(/<meta\s+(?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/g,'')
      .replace(/<link rel="canonical"[^>]*>/,'');
    const tags = [
      `<meta name="description" content="${escape(data.description)}">`,
      `<meta name="robots" content="${data.robots}">`,
      `<link rel="canonical" href="${data.canonical}">`,
      `<meta http-equiv="Content-Security-Policy" content="${escape(csp)}">`,
      `<meta name="referrer" content="strict-origin-when-cross-origin">`,
      ...Object.entries({'og:title':data.title,'og:description':data.description,'og:url':data.canonical,'og:type':'website','og:site_name':'Generational Intelligence Limited','og:image':socialImage,'og:image:alt':'Generational Intelligence Triskelion'}).map(([k,v])=>`<meta property="${k}" content="${escape(v)}">`),
      ...Object.entries({'twitter:title':data.title,'twitter:description':data.description,'twitter:card':'summary','twitter:image':socialImage}).map(([k,v])=>`<meta name="${k}" content="${escape(v)}">`),
    ].join('\n');
    html = html.replace(/(<meta charset="UTF-8"\s*\/?>)/i,'$1\n'+tags).replace('<div id="root"></div>',`<div id="root">${renderPage(route)}</div>`);
    const dir = route==='/' ? output : path.join(output,route.slice(1));
    await mkdir(dir,{recursive:true});
    await writeFile(path.join(dir,'index.html'),html);
    // Sidecars are optional hosting optimisations, never assumed negotiated by the host.
    await writeFile(path.join(dir,'index.html.gz'),gzipSync(html));
    await writeFile(path.join(dir,'index.html.br'),brotliCompressSync(html));
    console.log(`Prerendered ${route}`);
  }
} finally { await rm(bundle,{force:true}); }
