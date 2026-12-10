'use client';

import { useState } from 'react';
import { FollowTradeSheet, type TradeSide } from './follow-trade-sheet';
import type { MigrationTrace } from '../lib/trace-types';
import { destinationToken, rankRoutes } from './migration-data';
import { nativeSol, type Token } from './tokens';

const usdc: Token = { id: 'usd-coin', symbol: 'USDC', name: 'USD Coin', kind: 'stablecoins' };

export function TokenTrade({ token, trace }: { token: Token; trace?: MigrationTrace }) {
  const [trade, setTrade] = useState<{ side: TradeSide; destination: Token }>();
  function open(side: TradeSide) {
    const destination = rankRoutes(trace?.destinations ?? []).map(({ asset }) => destinationToken(asset))
      .find(item => item && item.id !== token.id);
    setTrade({ side, destination: destination ?? (token.kind === 'sol' ? usdc : nativeSol) });
  }

  return (
    <div className="token-trade-actions" role="group" aria-label={`Follow or exit ${token.symbol}`}>
      <button className="follow-primary" type="button" aria-haspopup="dialog" onClick={() => open('buy')}>Follow</button>
      <button className="subtle-button" type="button" aria-haspopup="dialog" onClick={() => open('sell')}>Exit</button>
      {trade && (
        <FollowTradeSheet source={token} destination={trade.destination} initialSide={trade.side}
          onClose={() => setTrade(undefined)}
        />
      )}
    </div>
  );
}
