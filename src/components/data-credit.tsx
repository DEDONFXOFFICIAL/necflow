export function DataCredit({ onchain = false }: { onchain?: boolean }) {
  return <a className="text-link data-credit" href={onchain ? 'https://www.geckoterminal.com' : 'https://www.coingecko.com/en/api'}
    target="_blank" rel="noreferrer">{onchain ? 'On-chain data provided by GeckoTerminal' : 'Data provided by CoinGecko'}</a>;
}
