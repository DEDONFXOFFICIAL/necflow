import { nectraderVersion } from '../../lib/nectrader';

export function GET() {
  const release = `v${nectraderVersion}-preview.1`;
  const apk = `NecTrader-${nectraderVersion}-arm64.apk`;
  const location = `https://github.com/DEDONFXOFFICIAL/nectrader/releases/download/${release}/${apk}`;

  return new Response(null, {
    status: 307,
    headers: { Location: location, 'Cache-Control': 'no-store' },
  });
}
