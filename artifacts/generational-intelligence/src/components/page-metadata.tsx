import { useEffect } from 'react';
import { useLocation } from 'wouter';
import { metadataFor, socialImage } from '@/lib/site-meta';

export function PageMetadata() {
  const [path] = useLocation();
  useEffect(() => {
    const metadata = metadataFor(path);
    document.title = metadata.title;
    const meta = (selector: string, attribute: string, value: string) => {
      let element = document.head.querySelector<HTMLMetaElement>(selector);
      if (!element) {
        element = document.createElement('meta');
        const match = selector.match(/\[(name|property)="([^"]+)"\]/);
        if (match) element.setAttribute(match[1]!, match[2]!);
        document.head.appendChild(element);
      }
      element.setAttribute(attribute, value);
    };
    meta('meta[name="description"]', 'content', metadata.description);
    meta('meta[name="robots"]', 'content', metadata.robots);
    for (const [key, value] of Object.entries({
      'og:title': metadata.title, 'og:description': metadata.description,
      'og:url': metadata.canonical, 'og:image': socialImage,
    })) meta(`meta[property="${key}"]`, 'content', value);
    for (const [key, value] of Object.entries({
      'twitter:title': metadata.title, 'twitter:description': metadata.description,
      'twitter:image': socialImage, 'twitter:card': 'summary',
    })) meta(`meta[name="${key}"]`, 'content', value);
    document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.setAttribute('href', metadata.canonical);
  }, [path]);
  return null;
}
