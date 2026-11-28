import type { NextConfig } from 'next';

const securityHeaders = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];
// Nothing frames the panel except a card payment's return page, which
// PayTR may open inside its payment frame on the billing page (the CSP's
// frame-ancestors 'self' there, src/proxy.ts).
const noFraming = [{ key: 'X-Frame-Options', value: 'DENY' }];

const nextConfig: NextConfig = {
    output: 'standalone',
    poweredByHeader: false,
    reactStrictMode: true,
    async headers() {
        return [
            { source: '/:path*', headers: securityHeaders },
            {
                source: '/((?!settings/billing/payment-success|settings/billing/payment-failed).*)',
                headers: noFraming,
            },
        ];
    },
};

export default nextConfig;
