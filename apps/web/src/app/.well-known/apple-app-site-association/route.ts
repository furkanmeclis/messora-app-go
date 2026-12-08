import { appleAppSiteAssociation, associationResponse } from '@/lib/app-links';

// Read from the environment at request time (docs/DEEP_LINKS.md).
export const dynamic = 'force-dynamic';

/** iOS Universal Links: the app IDs and the paths the app opens. */
export function GET() {
    return associationResponse(appleAppSiteAssociation(process.env));
}
