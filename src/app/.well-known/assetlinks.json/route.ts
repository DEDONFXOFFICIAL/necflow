// NecTrader's signing certificate, so wallets can verify the app that names necflow.xyz as its identity.
// Served from a route so the type is exactly "application/json": Phantom's verifier rejects any charset suffix.
const statements = [
  {
    relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
    target: {
      namespace: 'android_app',
      package_name: 'com.necflow.nektrader',
      sha256_cert_fingerprints: [
        'C6:C0:48:79:0D:3F:09:AF:CA:16:58:33:48:DC:62:05:28:AF:0B:20:0D:FA:70:EE:63:F5:BA:A9:FC:20:FD:82',
      ],
    },
  },
];

export function GET() {
  return new Response(JSON.stringify(statements, null, 2), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
  });
}
