import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import seoManifest from '../../seo/routes.json';

const SITE_ORIGIN = seoManifest.siteOrigin;
const OG_IMAGE_URL = seoManifest.ogImageUrl;
const INDEX_ROBOTS = seoManifest.indexRobots;
const NOINDEX_ROBOTS = seoManifest.noindexRobots;
const ROUTE_LD_ID = 'yaadse-route-ld';

interface PublicRouteSeo {
  path: string;
  title: string;
  description: string;
  breadcrumb: string;
  ogType: string;
  video?: {
    title: string;
    description: string;
    contentUrl: string;
    thumbnailUrl: string;
    uploadDate: string;
  };
}

interface DashboardRouteSeo {
  path: string;
  title: string;
  description: string;
}

const PUBLIC_ROUTE_MAP = new Map<string, PublicRouteSeo>(
  (seoManifest.publicRoutes as PublicRouteSeo[]).map((route) => [route.path, route])
);
const DASHBOARD_ROUTE_MAP = new Map<string, DashboardRouteSeo>(
  (seoManifest.dashboardRoutes as DashboardRouteSeo[]).map((route) => [route.path, route])
);

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function removeMetaTag(attr: 'name' | 'property', key: string) {
  const tag = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (tag) tag.remove();
}

function setLink(rel: string, href: string, hreflang?: string) {
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]`;
  let link = document.head.querySelector(selector) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', rel);
    if (hreflang) link.setAttribute('hreflang', hreflang);
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function RouteSeo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
    const isAuthRoute =
      normalized === '/login' ||
      normalized === '/signup' ||
      normalized === '/forgot-password' ||
      normalized === '/reset-password';
    const isDashboard =
      normalized === '/dashboard' || normalized.startsWith('/dashboard/') || isAuthRoute;

    const publicRoute = PUBLIC_ROUTE_MAP.get(normalized);
    const dashboardRoute = DASHBOARD_ROUTE_MAP.get(normalized);
    const isNotFound = !isDashboard && !publicRoute;

    const title = isDashboard
      ? dashboardRoute?.title || (isAuthRoute ? 'Account — YaadSe' : 'Dashboard — YaadSe')
      : isNotFound
        ? 'Page not found (404) — YaadSe'
        : publicRoute?.title || seoManifest.defaultTitle;
    const description = isDashboard
      ? dashboardRoute?.description || 'Private YaadSe family workspace for managing reminder calls and alerts.'
      : isNotFound
        ? 'The requested YaadSe page could not be found.'
        : publicRoute?.description || seoManifest.defaultDescription;
    const canonicalPath = isDashboard ? normalized : publicRoute?.path || normalized;
    const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
    const robots = isDashboard || isNotFound ? NOINDEX_ROBOTS : INDEX_ROBOTS;
    const ogType = !isDashboard && publicRoute?.ogType ? publicRoute.ogType : 'website';

    document.title = title;
    setMetaTag('name', 'description', description);
    setMetaTag('name', 'robots', robots);
    setMetaTag('name', 'googlebot', robots);
    setLink('canonical', canonicalUrl);
    setLink('alternate', canonicalUrl, 'en-IN');
    setLink('alternate', canonicalUrl, 'x-default');

    setMetaTag('property', 'og:type', ogType);
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:title', title);
    setMetaTag('property', 'og:description', description);
    setMetaTag('property', 'og:image', OG_IMAGE_URL);

    setMetaTag('name', 'twitter:url', canonicalUrl);
    setMetaTag('name', 'twitter:title', title);
    setMetaTag('name', 'twitter:description', description);
    setMetaTag('name', 'twitter:image', OG_IMAGE_URL);

    if (!isDashboard && publicRoute?.video) {
      setMetaTag('property', 'og:video', publicRoute.video.contentUrl);
      setMetaTag('property', 'og:video:secure_url', publicRoute.video.contentUrl);
      setMetaTag('property', 'og:video:type', 'video/mp4');
    } else {
      removeMetaTag('property', 'og:video');
      removeMetaTag('property', 'og:video:secure_url');
      removeMetaTag('property', 'og:video:type');
    }

    const existingRouteLd = document.getElementById(ROUTE_LD_ID);
    if (!isDashboard && publicRoute && publicRoute.path !== '/') {
      const breadcrumb = {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: publicRoute.breadcrumb, item: canonicalUrl },
        ],
      };

      const jsonLd = publicRoute.video
        ? {
            '@context': 'https://schema.org',
            '@graph': [
              breadcrumb,
              {
                '@type': 'VideoObject',
                name: publicRoute.video.title,
                description: publicRoute.video.description,
                thumbnailUrl: [publicRoute.video.thumbnailUrl],
                contentUrl: publicRoute.video.contentUrl,
                uploadDate: publicRoute.video.uploadDate,
                inLanguage: 'en-IN',
              },
            ],
          }
        : {
            '@context': 'https://schema.org',
            '@graph': [
              breadcrumb,
              {
                '@type': 'WebPage',
                url: canonicalUrl,
                name: publicRoute.title,
                description: publicRoute.description,
                inLanguage: 'en-IN',
                isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
              },
            ],
          };

      const script = existingRouteLd || document.createElement('script');
      script.id = ROUTE_LD_ID;
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(jsonLd);
      if (!existingRouteLd) {
        document.head.appendChild(script);
      }
    } else if (existingRouteLd) {
      existingRouteLd.remove();
    }
  }, [pathname]);

  return null;
}
