'use client';

import { useState } from 'react';
import { FollowTradeSheet, type TradeSide } from './follow-trade-sheet';
import type { MigrationTrace } from '../lib/trace-types';
import { destinationToken, rankRoutes } from './migration-data';
import type { Token } from './tokens';

const sol: Token = { id: 'solana', symbol: 'SOL', name: 'Solana', kind: 'sol', logo: '/tokens/sol.webp' };
const usdc: Token = { id: 'usd-coin', symbol: 'USDC', name: 'USD Coin', kind: 'stablecoins', logo: '/tokens/usdc.webp' };

export function TokenTrade({ token, trace }: { token: Token; trace?: MigrationTrace }) {
  const [trade, setTrade] = useState<{ side: TradeSide; destination: Token }>();
  function open(side: TradeSide) {
    const destination = rankRoutes(trace?.destinations ?? []).map(({ asset }) => destinationToken(asset))
      .find(item => item && item.id !== token.id);
    setTrade({ side, destination: destination ?? (token.kind === 'sol' ? usdc : sol) });
  }

  return (
    <div className="token-trade-actions" role="group" aria-label={`Trade ${token.symbol}`}>
      <button className="follow-primary" type="button" aria-haspopup="dialog" onClick={() => open('buy')}>Buy</button>
      <button className="subtle-button" type="button" aria-haspopup="dialog" onClick={() => open('sell')}>Sell</button>
      {trade && (
        <FollowTradeSheet source={token} destination={trade.destination} initialSide={trade.side}
          onClose={() => setTrade(undefined)}
        />
      )}
    </div>
  );
}
