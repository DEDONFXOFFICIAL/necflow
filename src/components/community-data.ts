import { roundedShares } from './migration-data';

type DemoBalanceCohort = {
  label: 'Whale-size addresses' | 'Retail-size addresses';
  addresses: number;
  share: number;
};

type DemoHolderWeek = {
  week: number;
  added: number;
  churned: number;
  net: number;
};

type DemoExit = {
  wallet: string;
  proceedsUsd: number;
  destination: 'SOL' | 'USDC' | 'USDG' | 'Unresolved';
};

export type CommunityDemo = {
  balanceSplit: DemoBalanceCohort[];
  holderWeeks: DemoHolderWeek[];
  holdTime: { averageDays: number; sampleSize: number };
  exits: DemoExit[];
  smartMoney: {
    buyingAddresses: number;
    sellingAddresses: number;
    direction: 'Buy-heavy' | 'Sell-heavy' | 'Balanced';
  };
};

/** Creates a repeatable example independent of any reported wallet or market data. */
export function generateCommunityDemo(tokenId: string): CommunityDemo {
  let seed = 2_166_136_261;
  for (const character of tokenId) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16_777_619);
  }
  function between(min: number, max: number) {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
    return min + Math.floor((seed / 4_294_967_296) * (max - min + 1));
  }

  const balanceCounts = [between(64, 226), between(730, 3_170)];
  const [whaleShare, retailShare] = roundedShares(balanceCounts);
  const holderWeeks = Array.from({ length: 4 }, (_, index) => {
    const added = between(80, 510);
    const churned = between(62, 430);
    return { week: index + 1, added, churned, net: added - churned };
  });
  const durations = Array.from({ length: between(24, 68) }, () =>
    between(2, 96),
  );
  const destinations = ['SOL', 'USDC', 'USDG', 'Unresolved'] as const;
  const exits = Array.from({ length: 3 }, (_, index) => ({
    wallet: `Simulated wallet ${index + 1}`,
    proceedsUsd: between(2_300, 48_900),
    destination: destinations[between(0, destinations.length - 1)],
  })).sort((left, right) => right.proceedsUsd - left.proceedsUsd);
  const buyingAddresses = between(3, 22);
  const sellingAddresses = between(3, 22);
  return {
    balanceSplit: [
      {
        label: 'Whale-size addresses',
        addresses: balanceCounts[0],
        share: whaleShare,
      },
      {
        label: 'Retail-size addresses',
        addresses: balanceCounts[1],
        share: retailShare,
      },
    ],
    holderWeeks,
    holdTime: {
      averageDays:
        durations.reduce((total, days) => total + days, 0) / durations.length,
      sampleSize: durations.length,
    },
    exits,
    smartMoney: {
      buyingAddresses,
      sellingAddresses,
      direction:
        buyingAddresses === sellingAddresses
          ? 'Balanced'
          : buyingAddresses > sellingAddresses
            ? 'Buy-heavy'
            : 'Sell-heavy',
    },
  };
}
