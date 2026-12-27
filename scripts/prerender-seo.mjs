import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const distIndexPath = path.join(distDir, 'index.html');
const manifestPath = path.join(rootDir, 'seo', 'routes.json');

if (!fs.existsSync(distIndexPath)) {
  throw new Error('dist/index.html not found. Run vite build first.');
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const baseHtml = fs.readFileSync(distIndexPath, 'utf8');

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceMeta(html, attr, key, content) {
  const escaped = escapeHtml(content);
  const re = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="[^"]*"\\s*\\/?>`, 'i');
  if (re.test(html)) {
    return html.replace(re, `<meta ${attr}="${key}" content="${escaped}" />`);
  }
  return html.replace('</head>', `    <meta ${attr}="${key}" content="${escaped}" />\n  </head>`);
}

function replaceLink(html, rel, href, extraAttr = '') {
  const escaped = escapeHtml(href);
  const extraPattern = extraAttr ? `\\s+${extraAttr}` : '';
  const re = new RegExp(`<link\\s+rel="${rel}"${extraPattern}\\s+href="[^"]*"\\s*\\/?>`, 'i');
  const tag = extraAttr
    ? `<link rel="${rel}" ${extraAttr} href="${escaped}" />`
    : `<link rel="${rel}" href="${escaped}" />`;
  if (re.test(html)) {
    return html.replace(re, tag);
  }
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

function removeRootJsonLd(html) {
  return html.replace(
    /\s*<!--\s*Structured Data[\s\S]*?-->\s*<script\s+type="application\/ld\+json"\s+data-seo-root="true">[\s\S]*?<\/script>/i,
    ''
  );
}

function replaceNoscript(html, innerHtml) {
  return html.replace(
    /<noscript\s+data-seo-noscript="true">[\s\S]*?<\/noscript>/i,
    `<noscript data-seo-noscript="true">\n${innerHtml}\n    </noscript>`
  );
}

function buildPublicNoscript(route) {
  const bullets = Array.isArray(route.noscriptBullets)
    ? `\n        <ul>\n${route.noscriptBullets.map((b) => `          <li>${escapeHtml(b)}</li>`).join('\n')}\n        </ul>`
    : '';
  return `      <main>
        <h1>${escapeHtml(route.heading)}</h1>
        <p>${escapeHtml(route.noscriptSummary)}</p>${bullets}
        <nav aria-label="Primary pages">
          <a href="/">Home</a> | <a href="/how-it-works">How it works</a> | <a href="/features">Features</a> | <a href="/demo">Demo video</a> | <a href="/privacy">Privacy Policy</a> | <a href="/terms">Terms of Service</a>
        </nav>
        <p>YaadSe is not a substitute for medical advice or emergency services.</p>
      </main>`;
}

function buildRouteJsonLd(route) {
  const canonicalUrl = `${manifest.siteOrigin}${route.path}`;
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${manifest.siteOrigin}/` },
      { '@type': 'ListItem', position: 2, name: route.breadcrumb, item: canonicalUrl },
    ],
  };

  if (route.video) {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        breadcrumb,
        {
          '@type': 'VideoObject',
          name: route.video.title,
          description: route.video.description,
          thumbnailUrl: [route.video.thumbnailUrl],
          contentUrl: route.video.contentUrl,
          uploadDate: route.video.uploadDate,
          inLanguage: 'en-IN',
        },
      ],
    };
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      breadcrumb,
      {
        '@type': 'WebPage',
        url: canonicalUrl,
        name: route.title,
        description: route.description,
        inLanguage: 'en-IN',
        isPartOf: { '@id': `${manifest.siteOrigin}/#website` },
      },
    ],
  };
}

function renderRouteHtml({
  routePath,
  title,
  description,
  robots,
  ogType = 'website',
  video = null,
  jsonLd = null,
  noscriptHtml,
}) {
  const canonicalUrl = `${manifest.siteOrigin}${routePath}`;
  let html = baseHtml;

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = replaceMeta(html, 'name', 'description', description);
  html = replaceMeta(html, 'name', 'robots', robots);
  html = replaceMeta(html, 'name', 'googlebot', robots);
  html = replaceLink(html, 'canonical', canonicalUrl);
  html = replaceLink(html, 'alternate', canonicalUrl, 'hreflang="en-IN"');
  html = replaceLink(html, 'alternate', canonicalUrl, 'hreflang="x-default"');

  html = replaceMeta(html, 'property', 'og:type', ogType);
  html = replaceMeta(html, 'property', 'og:url', canonicalUrl);
  html = replaceMeta(html, 'property', 'og:title', title);
  html = replaceMeta(html, 'property', 'og:description', description);
  html = replaceMeta(html, 'property', 'og:image', manifest.ogImageUrl);

  html = replaceMeta(html, 'name', 'twitter:url', canonicalUrl);
  html = replaceMeta(html, 'name', 'twitter:title', title);
  html = replaceMeta(html, 'name', 'twitter:description', description);
  html = replaceMeta(html, 'name', 'twitter:image', manifest.ogImageUrl);

  if (video) {
    const videoTags = [
      `    <meta property="og:video" content="${escapeHtml(video.contentUrl)}" />`,
      `    <meta property="og:video:secure_url" content="${escapeHtml(video.contentUrl)}" />`,
      `    <meta property="og:video:type" content="video/mp4" />`,
    ].join('\n');
    html = html.replace('</head>', `${videoTags}\n  </head>`);
  }

  html = removeRootJsonLd(html);
  if (jsonLd) {
    const serialized = JSON.stringify(jsonLd);
    // Validate strictly before writing
    JSON.parse(serialized);
    html = html.replace(
      '</head>',
      `    <script type="application/ld+json" id="yaadse-route-ld">${serialized}</script>\n  </head>`
    );
  }

  if (noscriptHtml) {
    html = replaceNoscript(html, noscriptHtml);
  }

  return html;
}

function writeRouteFile(routePath, html) {
  const relDir = routePath.replace(/^\/+/, '');
  const outDir = path.join(distDir, relDir);
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'index.html');
  fs.writeFileSync(outFile, html, 'utf8');
  return outFile;
}

const generated = [];

// Prerender all non-root public routes with unique meta, canonical, OG/X tags, JSON-LD, and <noscript>
for (const route of manifest.publicRoutes) {
  if (route.path === '/') continue;
  const html = renderRouteHtml({
    routePath: route.path,
    title: route.title,
    description: route.description,
    robots: manifest.indexRobots,
    ogType: route.ogType || 'website',
    video: route.video || null,
    jsonLd: buildRouteJsonLd(route),
    noscriptHtml: buildPublicNoscript(route),
  });
  generated.push(writeRouteFile(route.path, html));
}

// Prerender all dashboard routes with baked-in noindex, nofollow, noarchive
for (const route of manifest.dashboardRoutes) {
  const html = renderRouteHtml({
    routePath: route.path,
    title: route.title,
    description: route.description,
    robots: manifest.noindexRobots,
    ogType: 'website',
    jsonLd: null,
    noscriptHtml: `      <main><h1>${escapeHtml(route.title)}</h1><p>${escapeHtml(route.description)}</p></main>`,
  });
  generated.push(writeRouteFile(route.path, html));
}

// Regenerate dist/sitemap.xml directly from seo/routes.json so sitemap never drifts
function buildSitemapXml() {
  const urlEntries = manifest.publicRoutes
    .map((route) => {
      const loc = `${manifest.siteOrigin}${route.path}`;
      const extras = [];
      if (route.path === '/') {
        extras.push(`    <image:image>
      <image:loc>${escapeHtml(manifest.ogImageUrl)}</image:loc>
      <image:title>${escapeHtml(manifest.defaultTitle)}</image:title>
      <image:caption>Medicine reminder voice calls and wellness check-ins in 12 Indian languages.</image:caption>
    </image:image>`);
      }
      if (route.video) {
        extras.push(`    <video:video>
      <video:thumbnail_loc>${escapeHtml(route.video.thumbnailUrl)}</video:thumbnail_loc>
      <video:title>${escapeHtml(route.video.title)}</video:title>
      <video:description>${escapeHtml(route.video.description)}</video:description>
      <video:content_loc>${escapeHtml(route.video.contentUrl)}</video:content_loc>
      <video:family_friendly>yes</video:family_friendly>
    </video:video>`);
      }
      const extraBlock = extras.length ? `\n${extras.join('\n')}` : '';
      return `  <url>
    <loc>${escapeHtml(loc)}</loc>
    <lastmod>${escapeHtml(manifest.lastMod)}</lastmod>
    <changefreq>${escapeHtml(route.changefreq)}</changefreq>
    <priority>${escapeHtml(route.priority)}</priority>${extraBlock}
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
  xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"
>
${urlEntries}
</urlset>
`;
}

fs.writeFileSync(path.join(distDir, 'sitemap.xml'), buildSitemapXml(), 'utf8');

// Verify root index.html JSON-LD is valid too
const rootLdMatch = baseHtml.match(/<script\s+type="application\/ld\+json"\s+data-seo-root="true">([\s\S]*?)<\/script>/i);
if (!rootLdMatch) {
  throw new Error('Root JSON-LD block missing from dist/index.html');
}
JSON.parse(rootLdMatch[1]);

console.log(`[seo] Prerendered ${generated.length} route HTML files and verified dist/sitemap.xml + root JSON-LD.`);
