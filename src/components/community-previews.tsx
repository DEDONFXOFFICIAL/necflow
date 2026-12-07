import {
  ArrowUpRight,
  Clock,
  Fish,
  Signal,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { number, usd } from '../lib/market-types';
import { generateCommunityDemo } from './community-data';
import { percent } from './migration-data';
import { DemoBadge } from './signals';

const daysFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const signedCount = new Intl.NumberFormat('en-US', {
  signDisplay: 'exceptZero',
});

function DemoPanel({
  title,
  icon: Icon,
  source,
  children,
}: {
  title: string;
  icon: LucideIcon;
  source: string;
  children: ReactNode;
}) {
  return (
    <section className="research-panel community-demo-panel" aria-label={title}>
      <div className="research-heading">
        <span className="panel-icon">
          <Icon size={18} aria-hidden="true" />
        </span>
        <div>
          <h2>{title}</h2>
        </div>
        <DemoBadge />
      </div>
      {children}
      <p className="research-note">
        <strong>Missing source</strong> {source}
      </p>
    </section>
  );
}

export function CommunityPreviews({ tokenId }: { tokenId: string }) {
  const demo = generateCommunityDemo(tokenId);

  return (
    <section
      className="community-demo-grid"
      aria-label="Community research previews"
    >
      <DemoPanel
        title="Whale vs retail split"
        icon={Fish}
        source="Address-level balance snapshots with pool and custodian labels."
      >
        <p className="research-note">
          Example address cohorts grouped by balance size.
        </p>
        <div className="community-split" aria-hidden="true">
          {demo.balanceSplit.map(({ label, share }) => (
            <span key={label} style={{ flexBasis: percent.format(share) }} />
          ))}
        </div>
        <dl className="community-demo-values">
          {demo.balanceSplit.map(({ label, addresses, share }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                {number.format(addresses)}{' '}
                <span data-share-of="demo-address-split">
                  {percent.format(share)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </DemoPanel>

      <DemoPanel
        title="New vs churned holders"
        icon={Users}
        source="Weekly token balance snapshots matched by holding address."
      >
        <table className="analytics-table">
          <caption className="sr-only">
            Example weekly changes in holding addresses
          </caption>
          <thead>
            <tr>
              <th scope="col">Week</th>
              <th scope="col">New</th>
              <th scope="col">Churned</th>
              <th scope="col">Net</th>
            </tr>
          </thead>
          <tbody>
            {demo.holderWeeks.map(({ week, added, churned, net }) => (
              <tr key={week}>
                <th scope="row">Week {week}</th>
                <td>{number.format(added)}</td>
                <td>{number.format(churned)}</td>
                <td>{signedCount.format(net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DemoPanel>

      <DemoPanel
        title="Average hold time"
        icon={Clock}
        source="Timestamped acquisitions and sales matched to each address’s holding lots."
      >
        <p className="community-demo-stat">
          {daysFormat.format(demo.holdTime.averageDays)} <span>days</span>
        </p>
        <p className="research-note">
          Mean across {number.format(demo.holdTime.sampleSize)} simulated
          holding periods.
        </p>
      </DemoPanel>

      <DemoPanel
        title="Top exiting wallets"
        icon={ArrowUpRight}
        source="Seller-linked Solana swaps and transfers across pools."
      >
        <table className="analytics-table">
          <caption className="sr-only">
            Example wallets ranked by modeled sale proceeds
          </caption>
          <thead>
            <tr>
              <th scope="col">Wallet</th>
              <th scope="col">Proceeds</th>
              <th scope="col">Destination</th>
            </tr>
          </thead>
          <tbody>
            {demo.exits.map(({ wallet, proceedsUsd, destination }) => (
              <tr key={wallet}>
                <th scope="row">{wallet}</th>
                <td>{usd(proceedsUsd, true)}</td>
                <td>{destination}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DemoPanel>

      <DemoPanel
        title="Smart-money signal"
        icon={Signal}
        source="Wallet-level realized P&L history matched to swap activity."
      >
        <p className="community-demo-stat">{demo.smartMoney.direction}</p>
        <p className="research-note">
          Example activity for a hypothetical historically profitable cohort.
        </p>
        <dl className="community-demo-values">
          <div>
            <dt>Buying addresses</dt>
            <dd>{number.format(demo.smartMoney.buyingAddresses)}</dd>
          </div>
          <div>
            <dt>Selling addresses</dt>
            <dd>{number.format(demo.smartMoney.sellingAddresses)}</dd>
          </div>
        </dl>
      </DemoPanel>
    </section>
  );
}
