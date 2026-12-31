import type { NextConfig } from 'next';

const securityHeaders = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];
// Nothing frames the panel except the card payment's frame-exit page,
// which PayTR opens inside its payment frame on the billing page (the
// CSP's frame-ancestors 'self' there, src/proxy.ts).
const noFraming = [{ key: 'X-Frame-Options', value: 'DENY' }];

const nextConfig: NextConfig = {
    output: 'standalone',
    poweredByHeader: false,
    reactStrictMode: true,
    // A streamed page may name its icon after the browser has already asked
    // for the default address.
    async rewrites() {
        return [{ source: '/favicon.ico', destination: '/bff/favicon' }];
    },
    async headers() {
        return [
            { source: '/:path*', headers: securityHeaders },
            {
                source: '/((?!payment/return).*)',
                headers: noFraming,
            },
        ];
    },
};

export default nextConfig;
