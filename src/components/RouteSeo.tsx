import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const SITE_ORIGIN = 'https://yaadse.vercel.app';
const OG_IMAGE_URL = `${SITE_ORIGIN}/og-image.jpg`;
const INDEX_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
const NOINDEX_ROBOTS = 'noindex, nofollow, noarchive';
const ROUTE_LD_ID = 'yaadse-route-ld';

interface RouteSeoEntry {
  title: string;
  description: string;
  canonicalPath: string;
  robots: string;
  ogType?: 'website' | 'video.other';
  jsonLd?: Record<string, unknown>;
}

const DEFAULT_SEO: RouteSeoEntry = {
  title: 'YaadSe — Timely calls. Peace of mind.',
  description:
    'YaadSe calls parents at medicine time on any mobile or landline, checks how they feel in 12 Indian languages, and keeps your family updated.',
  canonicalPath: '/',
  robots: INDEX_ROBOTS,
  ogType: 'website',
};

const ROUTE_SEO_MAP: Record<string, RouteSeoEntry> = {
  '/': DEFAULT_SEO,
  '/features': {
    title: 'Features — YaadSe',
    description:
      'Explore YaadSe medicine-name voice calls, wellness check-ins, missed-call retries, problem alerts, and 12 Indian language greetings.',
    canonicalPath: '/features',
    robots: INDEX_ROBOTS,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'Features', item: `${SITE_ORIGIN}/features` },
      ],
    },
  },
  '/how-it-works': {
    title: 'How It Works — YaadSe',
    description:
      'See how YaadSe schedules IST reminder calls, checks in gently on any mobile or landline, retries missed rings, and updates your family.',
    canonicalPath: '/how-it-works',
    robots: INDEX_ROBOTS,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'How it works', item: `${SITE_ORIGIN}/how-it-works` },
      ],
    },
  },
  '/demo': {
    title: 'Demo Video — YaadSe',
    description:
      'Watch a walkthrough of YaadSe placing a morning medicine reminder call, asking how your parent feels, and updating the family dashboard.',
    canonicalPath: '/demo',
    robots: INDEX_ROBOTS,
    ogType: 'video.other',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Demo', item: `${SITE_ORIGIN}/demo` },
          ],
        },
        {
          '@type': 'VideoObject',
          name: 'YaadSe — Medicine Reminder Voice Call Demo',
          description:
            'Walkthrough showing how YaadSe places a scheduled medicine reminder call, asks how your parent feels, and updates the family dashboard.',
          thumbnailUrl: [OG_IMAGE_URL],
          contentUrl: `${SITE_ORIGIN}/assets/yaadse-demo.mp4`,
          uploadDate: '2026-12-27',
          inLanguage: 'en-IN',
        },
      ],
    },
  },
  '/privacy': {
    title: 'Privacy Policy — YaadSe',
    description:
      'Read how YaadSe handles call consent, contact numbers, voice call notes, retention, and privacy choices for families.',
    canonicalPath: '/privacy',
    robots: INDEX_ROBOTS,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'Privacy Policy', item: `${SITE_ORIGIN}/privacy` },
      ],
    },
  },
  '/terms': {
    title: 'Terms of Service — YaadSe',
    description:
      'Review YaadSe terms of service, eligibility, automated call consent, schedule responsibilities, and medical disclaimer.',
    canonicalPath: '/terms',
    robots: INDEX_ROBOTS,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'Terms of Service', item: `${SITE_ORIGIN}/terms` },
      ],
    },
  },
};

const DASHBOARD_TITLES: Record<string, string> = {
  '/dashboard': 'Today Dashboard — YaadSe',
  '/dashboard/schedule': 'Schedule — YaadSe',
  '/dashboard/history': 'Call History — YaadSe',
  '/dashboard/notifications': 'Notifications — YaadSe',
  '/dashboard/family': 'Family & Alerts — YaadSe',
};

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function setCanonical(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function RouteSeo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
    const isDashboard = normalized === '/dashboard' || normalized.startsWith('/dashboard/');

    const entry: RouteSeoEntry = isDashboard
      ? {
          title: DASHBOARD_TITLES[normalized] || 'Dashboard — YaadSe',
          description: 'Private YaadSe family workspace for managing reminder calls and alerts.',
          canonicalPath: normalized,
          robots: NOINDEX_ROBOTS,
          ogType: 'website',
        }
      : ROUTE_SEO_MAP[normalized] || DEFAULT_SEO;

    const canonicalUrl = `${SITE_ORIGIN}${entry.canonicalPath}`;

    document.title = entry.title;
    setMetaTag('name', 'description', entry.description);
    setMetaTag('name', 'robots', entry.robots);
    setMetaTag('name', 'googlebot', entry.robots);
    setCanonical(canonicalUrl);

    setMetaTag('property', 'og:type', entry.ogType || 'website');
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:title', entry.title);
    setMetaTag('property', 'og:description', entry.description);
    setMetaTag('property', 'og:image', OG_IMAGE_URL);

    setMetaTag('name', 'twitter:url', canonicalUrl);
    setMetaTag('name', 'twitter:title', entry.title);
    setMetaTag('name', 'twitter:description', entry.description);
    setMetaTag('name', 'twitter:image', OG_IMAGE_URL);

    const existingRouteLd = document.getElementById(ROUTE_LD_ID);
    if (entry.jsonLd) {
      const script = existingRouteLd || document.createElement('script');
      script.id = ROUTE_LD_ID;
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(entry.jsonLd);
      if (!existingRouteLd) {
        document.head.appendChild(script);
      }
    } else if (existingRouteLd) {
      existingRouteLd.remove();
    }
  }, [pathname]);

  return null;
}
