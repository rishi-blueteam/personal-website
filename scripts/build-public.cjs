'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const createDOMPurify = require('dompurify');
const { marked } = require('marked');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist');
const SITE_URL = (process.env.SITE_URL || 'https://www.r-secops.in').replace(/\/$/, '');
const STATIC_COPY = ['index.html', 'admin-kx9f2.html', 'CNAME', 'assets', 'css', 'html', 'js'];

function esc(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function stripMarkdown(value = '') {
  return String(value)
    .replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_>#~|]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function loadConfig() {
  const source = fs.readFileSync(path.join(ROOT, 'js', 'writeups-data.js'), 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox, { timeout: 1000 });
  if (!sandbox.window.WRITEUPS_CONFIG) throw new Error('WRITEUPS_CONFIG was not found in js/writeups-data.js');
  return sandbox.window.WRITEUPS_CONFIG;
}
function markdownUrl(item, config) {
  if (item.readme) {
    if (/^https?:\/\//i.test(item.readme)) {
      return item.readme.replace('github.com', 'raw.githubusercontent.com').replace('/blob/', '/');
    }
    return new URL(item.readme, new URL(config.basePath, SITE_URL + '/')).href;
  }
  if (item.path) return new URL(item.path, new URL(config.basePath, SITE_URL + '/')).href;
  return null;
}
async function getMarkdown(item, config) {
  const url = markdownUrl(item, config);
  if (!url) return null;
  if (url.startsWith(SITE_URL + '/')) {
    const local = path.join(ROOT, decodeURIComponent(new URL(url).pathname).replace(/^\//, ''));
    if (fs.existsSync(local)) return fs.readFileSync(local, 'utf8');
  }
  const response = await fetch(url, { headers: { 'user-agent': 'R-SecOps-SEO-Build/1.0' }, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${item.id}: Markdown fetch failed (${response.status}) at ${url}`);
  const text = await response.text();
  if (!text.trim() || /^\s*<(?:!doctype|html)/i.test(text)) throw new Error(`${item.id}: source did not return Markdown`);
  if (Buffer.byteLength(text, 'utf8') > 2 * 1024 * 1024) throw new Error(`${item.id}: Markdown exceeds 2 MB`);
  return text;
}
function renderMarkdown(markdown, sourceUrl) {
  const cleanMd = String(markdown).replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, '');
  const raw = marked.parse(cleanMd, { gfm: true, breaks: false });
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: SITE_URL + '/' });
  const purify = createDOMPurify(dom.window);
  const safe = purify.sanitize(raw, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'textarea', 'select', 'button', 'link', 'meta', 'base'],
    FORBID_ATTR: ['style', 'srcset', 'formaction'],
    ALLOW_DATA_ATTR: false
  });
  const container = dom.window.document.createElement('article');
  container.className = 'wr-article';
  container.innerHTML = safe;
  const used = new Set();
  const slug = s => s.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-') || 'section';
  container.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(h => {
    const base = 'rep-' + slug(h.textContent); let id = base, n = 2;
    while (used.has(id)) id = base + '-' + n++;
    used.add(id); h.id = id;
  });
  container.querySelectorAll('a[href]').forEach(a => {
    try {
      const rawHref = a.getAttribute('href');
      const u = new URL(rawHref, /^assets\//i.test(rawHref) ? SITE_URL + '/' : sourceUrl);
      if (!['http:', 'https:', 'mailto:'].includes(u.protocol)) throw new Error('bad protocol');
      a.href = u.href;
      if (u.protocol !== 'mailto:') { a.target = '_blank'; a.rel = 'noopener noreferrer nofollow'; }
    } catch { a.removeAttribute('href'); }
  });
  container.querySelectorAll('img').forEach(img => {
    try {
      const rawSrc = img.getAttribute('src') || '';
      const u = new URL(rawSrc, /^assets\//i.test(rawSrc) ? SITE_URL + '/' : sourceUrl);
      if (!['http:', 'https:'].includes(u.protocol)) throw new Error('bad image protocol');
      img.src = u.href; img.loading = 'lazy'; img.decoding = 'async';
    } catch { img.remove(); }
  });
  const html = container.outerHTML;
  dom.window.close();
  return html;
}
function buildArticleDocument(template, item, category, markdownHtml, canonical, description) {
  const title = `${item.title} | R-SecOps`;
  const date = item.date && /^\d{4}-\d{2}(-\d{2})?$/.test(item.date) ? item.date : '';
  const schema = {
    '@context': 'https://schema.org', '@type': 'TechArticle',
    headline: item.title, description, url: canonical,
    author: { '@type': 'Person', name: 'Rishi Shorey', url: SITE_URL + '/' },
    publisher: { '@type': 'Organization', name: 'R-SecOps', url: SITE_URL + '/' },
    mainEntityOfPage: canonical,
    ...(date ? { datePublished: date.length === 7 ? date + '-01' : date } : {}),
    ...(Array.isArray(item.tags) && item.tags.length ? { keywords: item.tags.join(', ') } : {})
  };
  let html = template;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(title)}</title>`);
  html = html.replace(/<head([^>]*)>/i, `<head$1>\n  <base href="/">`);
  const meta = `\n  <meta name="description" content="${esc(description)}">\n  <meta name="robots" content="index,follow,max-image-preview:large">\n  <link rel="canonical" href="${esc(canonical)}">\n  <meta property="og:type" content="article">\n  <meta property="og:title" content="${esc(item.title)}">\n  <meta property="og:description" content="${esc(description)}">\n  <meta property="og:url" content="${esc(canonical)}">\n  <meta name="twitter:card" content="summary_large_image">\n  <script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>\n`;
  html = html.replace(/<\/head>/i, `${meta}</head>`);
  html = html.replace(/<div class="wv-overlay" id="wv"\s+hidden>/i, '<div class="wv-overlay" id="wv">');
  html = html.replace(/<div class="wv-body" id="wv-body" tabindex="0" aria-live="polite"><\/div>/i,
    `<div class="wv-body" id="wv-body" tabindex="0" aria-live="polite">${markdownHtml}</div>`);
  html = html.replace(/<body([^>]*)>/i, '<body$1 class="seo-writeup-route">');
  html = html.replace(/<\/body>/i, '<script>document.documentElement.classList.add("wv-lock");</script></body>');
  return html;
}

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const entry of STATIC_COPY) {
    const src = path.join(ROOT, entry);
    if (!fs.existsSync(src)) continue;
    fs.cpSync(src, path.join(OUT, entry), {
      recursive: true,
      filter: p => {
        const rel = path.relative(ROOT, p).replaceAll('\\', '/');
        return rel !== 'html/admin-kx9f2.html' && !fs.lstatSync(p).isSymbolicLink();
      }
    });
  }

  const config = loadConfig();
  const templatePath = path.join(ROOT, 'html', 'blogs.html');
  if (!fs.existsSync(templatePath)) throw new Error('Expected html/blogs.html was not found.');
  const template = fs.readFileSync(templatePath, 'utf8');
  const urls = [SITE_URL + '/', SITE_URL + '/html/blogs.html'];
  const sitemapItems = [];
  for (const item of config.items || []) {
    if (!(item.path || item.readme)) continue; // External articles remain external; do not duplicate them.
    const markdown = await getMarkdown(item, config);
    const sourceUrl = markdownUrl(item, config);
    const markdownHtml = renderMarkdown(markdown, sourceUrl);
    const description = (item.summary || stripMarkdown(markdown)).slice(0, 300).trim();
    const canonical = `${SITE_URL}/writeups/${encodeURIComponent(item.id)}/`;
    const category = (config.categories || []).find(c => c.id === item.category)?.label || 'Writeup';
    const page = buildArticleDocument(template, item, category, markdownHtml, canonical, description);
    const destination = path.join(OUT, 'writeups', item.id);
    fs.mkdirSync(destination, { recursive: true });
    fs.writeFileSync(path.join(destination, 'index.html'), page, 'utf8');
    sitemapItems.push({ loc: canonical, lastmod: item.date && item.date.length === 10 ? item.date : undefined });
    console.log(`Generated ${canonical}`);
  }

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.concat(sitemapItems.map(x => x.loc)).map(u => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`;
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), sitemap, 'utf8');
  const robots = `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`;
  fs.writeFileSync(path.join(OUT, 'robots.txt'), robots, 'utf8');
  console.log(`Public output built with ${sitemapItems.length} individual writeup pages.`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
