import type { NextConfig } from "next";
import { resolveApiUrl } from "./src/lib/config/apiUrl";

export function generateCsp(): string {
  const isProd = process.env.NODE_ENV === 'production';

  const defaultSrc = "'self'";
  const scriptSrc = "'self' 'unsafe-inline'"; // Strictly omit 'unsafe-eval'
  const styleSrc = "'self' 'unsafe-inline'";
  const imgSrc = "'self' blob: data:"; // No arbitrary https: wildcard
  const fontSrc = "'self' data:";
  const frameAncestors = "'none'";
  const objectSrc = "'none'";
  const baseUri = "'self'";
  const formAction = "'self'";

  let connectSrc = "'self'";

  if (isProd) {
    // In production, NEXT_PUBLIC_API_URL is mandatory and strictly validated.
    // Missing, malformed, HTTP, or loopback hostnames throw a fatal build exception.
    const resolvedUrl = resolveApiUrl(process.env.NEXT_PUBLIC_API_URL, 'production');
    const resolvedOrigin = new URL(resolvedUrl).origin;
    connectSrc += ` ${resolvedOrigin}`;

    // Include upstream backend origin in connectSrc if configured
    const upstreamUrl = process.env.UPSTREAM_API_URL || process.env.RENDER_BACKEND_URL;
    if (upstreamUrl && upstreamUrl.trim()) {
      try {
        const upstreamOrigin = new URL(upstreamUrl.trim()).origin;
        if (!connectSrc.includes(upstreamOrigin)) {
          connectSrc += ` ${upstreamOrigin}`;
        }
      } catch {
        // ignore malformed upstream URL in CSP
      }
    }

    // Include direct Socket.IO server origin in connectSrc if configured
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL;
    if (socketUrl && socketUrl.trim()) {
      try {
        const socketOrigin = new URL(socketUrl.trim()).origin;
        const wsOrigin = socketOrigin.replace(/^http/, 'ws');
        if (!connectSrc.includes(socketOrigin)) {
          connectSrc += ` ${socketOrigin} ${wsOrigin}`;
        }
      } catch {
        // ignore malformed socket URL in CSP
      }
    }
  } else {
    // Development CSP allows localhost, 127.0.0.1, and Next.js / webpack / turbopack HMR WebSockets
    connectSrc = "'self' http://localhost:5000 http://127.0.0.1:5000 ws://localhost:3000 ws://127.0.0.1:3000 http://localhost:3000 http://127.0.0.1:3000";
  }

  return `
    default-src ${defaultSrc};
    script-src ${scriptSrc};
    style-src ${styleSrc};
    img-src ${imgSrc};
    font-src ${fontSrc};
    connect-src ${connectSrc};
    frame-ancestors ${frameAncestors};
    object-src ${objectSrc};
    base-uri ${baseUri};
    form-action ${formAction};
  `.replace(/\s{2,}/g, ' ').trim();
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    // When UPSTREAM_API_URL or RENDER_BACKEND_URL is configured, proxy /api/* to upstream backend
    const upstreamUrl = process.env.UPSTREAM_API_URL || process.env.RENDER_BACKEND_URL;
    if (upstreamUrl && upstreamUrl.trim()) {
      // Strip any trailing slash and trailing /api to prevent double-prefixing
      const cleanUpstream = upstreamUrl.trim().replace(/\/+$/, '').replace(/\/api\/?$/, '');
      return [
        {
          source: '/api/:path*',
          destination: `${cleanUpstream}/api/:path*`,
        },
      ];
    }
    return [];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: generateCsp(),
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
