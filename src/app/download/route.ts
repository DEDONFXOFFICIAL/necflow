import { nectraderDownloadPath } from '../../lib/nectrader';

export function GET() {
  return new Response(null, {
    status: 307,
    headers: { Location: nectraderDownloadPath, 'Cache-Control': 'no-store' },
  });
}
