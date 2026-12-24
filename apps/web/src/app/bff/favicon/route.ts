import { NextResponse } from 'next/server';
import { getAppearance } from '@/lib/server/appearance';

/**
 * The browser tab icon: the organisation logo when one is uploaded,
 * otherwise Messora's mark.
 */
export async function GET() {
    const a = await getAppearance();
    if (a.logo) {
        return new NextResponse(null, {
            status: 307,
            headers: {
                Location: `/bff/logo?v=${encodeURIComponent(a.logo.version)}`,
            },
        });
    }
    // The mark of components/messora-logo.tsx and the website's favicon.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<path d="M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H26l-12 9v-9a10 10 0 0 1-10-10V16A10 10 0 0 1 14 6z" fill="#3b4cca"/>
<path d="M19 39V24a5 5 0 0 1 10 0v15M29 24a5 5 0 0 1 10 0v15M39 24a5 5 0 0 1 6-4.9" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>
<circle cx="47" cy="17" r="4" fill="#2dd4a7"/>
</svg>`;
    return new NextResponse(svg, {
        headers: {
            'Content-Type': 'image/svg+xml',
            'Cache-Control': 'public, max-age=300',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy':
                "default-src 'none'; style-src 'unsafe-inline'",
        },
    });
}
