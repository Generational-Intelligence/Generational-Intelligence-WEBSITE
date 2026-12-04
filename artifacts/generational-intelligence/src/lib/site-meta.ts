export const corporateOrigin = 'https://www.generational-intelligence.com';
export const socialImage = corporateOrigin + '/brand-assets/gi-triskelion-original.png';
export const pageMetadata = {
  '/': {
    title: 'Generational Intelligence Limited | Software portfolio',
    description: 'An Irish software company researching and developing practical digital platforms: Angaro, GatherWell, CARMA and Hidden Gems. CRO 797252.',
  },
  '/company-information': {
    title: 'Company Information | Generational Intelligence Limited',
    description: 'Company identity, CRO 797252, software development activities and intended commercial model of Generational Intelligence Limited, Ireland.',
  },
  '/privacy': {
    title: 'Privacy Policy | Generational Intelligence Limited',
    description: 'How enquiries are handled on the Generational Intelligence corporate website, including storage, notification services and privacy limitations.',
  },
  '/terms': {
    title: 'Website Terms | Generational Intelligence Limited',
    description: 'Information about using the Generational Intelligence corporate website, product availability, external links and business enquiries.',
  },
} as const;

export function metadataFor(path: string) {
  const normalized = path.replace(/\/+$/, '') || '/';
  const known = Object.prototype.hasOwnProperty.call(pageMetadata, normalized);
  const key = known ? normalized as keyof typeof pageMetadata : '/';
  return {
    ...pageMetadata[key],
    canonical: corporateOrigin + (key === '/' ? '/' : key),
    robots: known ? 'index, follow' : 'noindex, follow',
  };
}
