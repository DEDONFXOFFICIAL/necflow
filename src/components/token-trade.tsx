'use client';

import { useState } from 'react';
import { FollowTradeSheet, type TradeSide } from './follow-trade-sheet';
import { getTimelineExample, type Migration } from './migration-data';
import { illustrativeTokens, type Token } from './tokens';

const sol = illustrativeTokens.find(({ id }) => id === 'solana')!;
const usdc = illustrativeTokens.find(({ id }) => id === 'usd-coin')!;

export function TokenTrade({ token, migration }: { token: Token; migration?: Migration }) {
  const [side, setSide] = useState<TradeSide>();
  const data = side ? migration ?? getTimelineExample(token).migration : undefined;
  const route = data?.destinations
    .filter(({ evidence, to }) => evidence === 'capital' && to.token)
    .sort((a, b) => b.amount - a.amount)[0];
  const destination = route?.to.token ?? (token.id === sol.id ? usdc : sol);

  return (
    <div className="token-trade-actions" role="group" aria-label={`Trade ${token.symbol}`}>
      <button className="follow-primary" type="button" aria-haspopup="dialog" onClick={() => setSide('buy')}>Buy</button>
      <button className="subtle-button" type="button" aria-haspopup="dialog" onClick={() => setSide('sell')}>Sell</button>
      {side && (
        <FollowTradeSheet source={token} destination={destination} initialSide={side}
          modeledRoute={route && data?.proceeds ? {
            proceedsShare: route.amount / data.proceeds,
            hoursAfterSale: route.hour,
          } : undefined}
          onClose={() => setSide(undefined)}
        />
      )}
    </div>
  );
}
