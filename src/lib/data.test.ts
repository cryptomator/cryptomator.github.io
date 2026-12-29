import { describe, expect, it } from 'vitest';
import type { Lang } from './content';
import { langData } from './data';

const FAQS = Object.keys(import.meta.glob('../../data/en/*_faq.yaml', { query: '?raw' })).map((file) => file.match(/\w+_faq/)![0] as `${string}_faq`);
const ids = (lang: Lang, name: `${string}_faq`) => langData(lang, name).map(({ Id }) => Id);

describe('FAQ ids', () => {
  it.each(FAQS)('%s lists the same ids in both languages', (name) => {
    expect(ids('de', name)).toEqual(ids('en', name));
  });

  it('are unique across the two pricing FAQs, which Pricing renders on one page', () => {
    const pageIds = [...ids('en', 'pricing_individuals_faq'), ...ids('en', 'pricing_teams_faq')];
    expect(new Set(pageIds).size).toBe(pageIds.length);
  });
});
