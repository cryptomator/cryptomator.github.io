import type { APIRoute } from 'astro';
import robots from '@/assets/robots.txt?raw';
import { isStaging } from '@/lib/params';

export const GET: APIRoute = () =>
  new Response(isStaging ? 'User-agent: *\nDisallow: /\n' : robots, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
