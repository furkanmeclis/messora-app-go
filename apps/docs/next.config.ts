import type { NextConfig } from 'next';

const securityHeaders = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    { key: 'X-Frame-Options', value: 'DENY' },
];

/**
 * The public API reference. Caddy sends /docs/api and everything below it
 * here on every app host (the shared app host, workspace sub-domains and
 * custom domains); the panel (apps/web) serves the rest.
 */
const nextConfig: NextConfig = {
    output: 'standalone',
    basePath: '/docs/api',
    poweredByHeader: false,
    reactStrictMode: true,
    // next dev would otherwise write a rules file into the app folder.
    agentRules: false,
    async headers() {
        return [
            { source: '/', headers: securityHeaders },
            // Only the reference's home page is indexed; every page below it
            // (operations, search, assets) is not (the pages also say so in
            // their robots meta).
            {
                source: '/:path+',
                headers: [
                    ...securityHeaders,
                    { key: 'X-Robots-Tag', value: 'noindex, follow' },
                ],
            },
        ];
    },
};

export default nextConfig;
