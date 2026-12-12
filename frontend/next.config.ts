import type { NextConfig } from 'next';

// Where the FastAPI backend listens. Read when the server starts (and at build time for `next build`).
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://127.0.0.1:8000';

const nextConfig: NextConfig = {
  // Cloudscape components import their own CSS files.
  transpilePackages: ['@cloudscape-design/components', '@cloudscape-design/component-toolkit'],
  // Same-origin proxy to the API: no CORS, and the session cookie stays first-party.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;
