import type { APIRoute } from 'astro';
import { feed } from '@/lib/feed';
import { languagePaths, routeLang } from '@/lib/routes';

export function getStaticPaths() {
  return languagePaths();
}

export const GET: APIRoute = ({ params, site }) => feed(routeLang(params), site!);
