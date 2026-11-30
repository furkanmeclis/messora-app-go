/**
 * DNS records as a registrar's panel asks for them. Panels (Spaceship,
 * GoDaddy, Cloudflare, Natro, …) want the host relative to the zone and
 * append the zone themselves: entering the full name creates
 * "_messora.deneme.example.com.example.com". The zone is the registrable
 * domain, with the usual two-level suffixes (com.tr, co.uk, …).
 */

const TWO_LEVEL = new Set([
    'com.tr',
    'net.tr',
    'org.tr',
    'gen.tr',
    'web.tr',
    'biz.tr',
    'info.tr',
    'av.tr',
    'dr.tr',
    'bel.tr',
    'edu.tr',
    'gov.tr',
    'k12.tr',
    'tv.tr',
    'name.tr',
    'tel.tr',
    'kep.tr',
    'co.uk',
    'org.uk',
    'me.uk',
    'ltd.uk',
    'com.au',
    'net.au',
    'org.au',
    'com.br',
    'co.jp',
    'co.nz',
    'co.za',
    'com.cy',
    'com.de',
]);

/** The registrable domain of host ("deneme.otopoly.app" → "otopoly.app"). */
export function zoneOf(host: string): string {
    const labels = host.toLowerCase().replace(/\.$/, '').split('.');
    if (labels.length <= 2) return labels.join('.');
    const lastTwo = labels.slice(-2).join('.');
    const take = TWO_LEVEL.has(lastTwo) ? 3 : 2;
    return labels.slice(-take).join('.');
}

/**
 * The host to type into the panel for name: the part before the zone, or
 * "@" for the zone itself.
 */
export function relativeHost(name: string): string {
    const n = name.toLowerCase().replace(/\.$/, '');
    const zone = zoneOf(n.replace(/^_messora\./, ''));
    if (n === zone) return '@';
    return n.endsWith('.' + zone) ? n.slice(0, -(zone.length + 1)) : n;
}

/** Whether host is a zone apex (most panels refuse a CNAME there). */
export function isApex(host: string): boolean {
    return relativeHost(host) === '@';
}
