import type { NextConfig } from 'next';

/** Set NEXT_OUTPUT=export for a purely static site, or standalone for the Docker image. */
const output = process.env.NEXT_OUTPUT as 'export' | 'standalone' | undefined;

/** For a site that lives below the root, e.g. /math-studio on GitHub Pages. */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

const config: NextConfig = {
  basePath,
  output,
  reactStrictMode: true,
  poweredByHeader: false,
  ...(output === 'export' ? {} : {
    async headers() {
      return [{ source: '/(.*)', headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ] }];
    },
  }),
};
export default config;
