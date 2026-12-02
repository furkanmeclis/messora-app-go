import type { NextConfig } from 'next';

const securityHeaders = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    { key: 'X-Frame-Options', value: 'DENY' },
];

/**
 * The public API references. Caddy sends /docs and everything below it here
 * on every app host (the shared app host, workspace sub-domains and custom
 * domains); the panel (apps/web) serves the rest. Two references live below
 * the base path, each with its own navigation and search: the Messora API
 * at /docs/api and the Partner API (notification providers) at
 * /docs/partner.
 */
const robots = { key: 'X-Robots-Tag', value: 'noindex, follow' };

const nextConfig: NextConfig = {
    output: 'standalone',
    basePath: '/docs',
    poweredByHeader: false,
    reactStrictMode: true,
    // next dev would otherwise write a rules file into the app folder.
    agentRules: false,
    async redirects() {
        return [
            { source: '/', destination: '/api', permanent: false },
            // The preview image moved up with the base path.
            { source: '/api/og.png', destination: '/og.png', permanent: true },
            // The Partner API's old section of the main reference; its pages
            // redirect to their new addresses (components/reference.tsx).
            {
                source: '/api/partner-api',
                destination: '/partner',
                permanent: true,
            },
        ];
    },
    async headers() {
        return [
            { source: '/:path*', headers: securityHeaders },
            // Only each reference's home page is indexed; every page below
            // it (operations, guides, search, assets) is not (the pages also
            // say so in their robots meta).
            { source: '/api/:path+', headers: [robots] },
            { source: '/partner/:path+', headers: [robots] },
            { source: '/_next/:path+', headers: [robots] },
        ];
    },
};

export default nextConfig;
