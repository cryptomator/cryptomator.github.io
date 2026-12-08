import type { APIRoute } from 'astro';
import { constScript, constScriptName } from '@/lib/const-script';

export function getStaticPaths() {
  return [{ params: { name: constScriptName } }];
}

export const GET: APIRoute = () => new Response(constScript, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
