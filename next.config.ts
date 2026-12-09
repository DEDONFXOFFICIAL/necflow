import type { NextConfig } from 'next';
import { tokenLogoRemotePatterns } from './src/lib/token-logos';

const config: NextConfig = {
  devIndicators: false,
  images: {
    remotePatterns: [...tokenLogoRemotePatterns],
    maximumRedirects: 0,
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'none'; sandbox;",
  },
};

export default config;
