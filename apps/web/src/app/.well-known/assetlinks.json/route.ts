import { assetLinks, associationResponse } from '@/lib/app-links';

// Read from the environment at request time (docs/DEEP_LINKS.md).
export const dynamic = 'force-dynamic';

/** Android App Links: the app's package and signing certificates. */
export function GET() {
    return associationResponse(assetLinks(process.env));
}
