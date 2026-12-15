import { nectraderPage } from '../../lib/nectrader';

export function GET() {
  return new Response(null, {
    status: 307,
    headers: { Location: nectraderPage, 'Cache-Control': 'no-store' },
  });
}
