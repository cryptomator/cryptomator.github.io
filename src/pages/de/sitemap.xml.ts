import type { APIRoute } from 'astro';
import { languageSitemap } from '@/lib/sitemap';

export const GET: APIRoute = ({ site }) => languageSitemap('de', site!);
