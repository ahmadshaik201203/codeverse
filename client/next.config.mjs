/** @type {import('next').NextConfig} */
import { PHASE_PRODUCTION_BUILD } from 'next/constants.js';

const isDev = process.env.NODE_ENV !== 'production';

/**
 * Origin of the CodeVerse API, allowed in `connect-src`.
 * Without it every authenticated request is reported as a CSP violation (the
 * policy is report-only, so it still worked, but the console filled with
 * errors and a future enforcement would have blocked the whole API).
 */
const apiOrigin = (() => {
  const configured = (process.env.NEXT_PUBLIC_API_URL ?? '').trim();
  if (!configured) return '';
  try {
    return new URL(configured).origin;
  } catch {
    return '';
  }
})();

/**
 * Baseline document headers. The CSP is report-only so it cannot break the
 * Monaco editor, Firebase popups or the sandboxed preview iframe while the
 * policy is validated in the field.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com https://*.firebaseapp.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://identitytoolkit.googleapis.com${apiOrigin ? ` ${apiOrigin}` : ''}${isDev ? ' http://localhost:5000 ws://localhost:3000' : ''}`,
  "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'geolocation=(), microphone=(), camera=()' },
  { key: 'Content-Security-Policy-Report-Only', value: contentSecurityPolicy },
];

if (!isDev) {
  securityHeaders.push({
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  });
}

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  // Long-lived caching for immutable static assets keeps repeat navigations
  // fast; the background artwork is the single largest first-screen asset.
  async headers() {
    const cache = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }];
    return [
      { source: '/:path*', headers: securityHeaders },
      // Production output is content-hashed, so an immutable header can never
      // pin the wrong file. Development chunks are rebuilt on every edit but
      // keep stable, unhashed URLs: an immutable header there makes the browser
      // reuse an outdated bundle indefinitely, which breaks hydration (and can
      // run superseded page code) after any change.
      ...(isDev ? [] : [{ source: '/_next/static/:path*', headers: cache }]),
      { source: '/backgrounds/:path*', headers: cache },
    ];
  },
};

export default (phase) => {
  const isProductionBuild =
    phase === PHASE_PRODUCTION_BUILD &&
    (process.env.npm_lifecycle_event === 'build' || process.argv.includes('build'));

  if (isProductionBuild) {
    const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
    if (!configuredApiUrl) {
      throw new Error(
        'Production client builds require NEXT_PUBLIC_API_URL to be set at build time (including /api).'
      );
    }

    let parsedApiUrl;
    try {
      parsedApiUrl = new URL(configuredApiUrl);
    } catch {
      throw new Error('NEXT_PUBLIC_API_URL must be an absolute http(s) URL ending in /api.');
    }

    if (
      !['http:', 'https:'].includes(parsedApiUrl.protocol) ||
      parsedApiUrl.pathname.replace(/\/+$/, '') !== '/api' ||
      parsedApiUrl.search ||
      parsedApiUrl.hash ||
      parsedApiUrl.username ||
      parsedApiUrl.password
    ) {
      throw new Error(
        'NEXT_PUBLIC_API_URL must be an http(s) API base ending in /api, without query, fragment, or credentials.'
      );
    }
  }

  return nextConfig;
};
