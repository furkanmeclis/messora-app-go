import { canBuy, type Offer } from './extension-offer.ts';

/** A package of the Market: a main extension and the parts it is made of. */
type Entry = {
    key: string;
    name: string;
    offer: Pick<Offer, 'state'> & { package: string | null };
};

/** Whether the part shows only inside its package: the package's own
 * parts are named after it ("mcp-inbox" of "mcp"). An extension of its
 * own that only needs the package (the AI assistant) keeps its card. */
export function isFolded(e: { key: string }, pkg: string | null): boolean {
    return pkg !== null && e.key.startsWith(`${pkg}-`);
}

/**
 * The catalogue as the Market lists it: each package once, with its parts,
 * in the catalogue's order. A part whose package is not in the list keeps
 * its own entry; one with a card of its own is counted in the package too.
 */
export function groupPackages<T extends Entry>(
    list: T[],
): (T & { parts: T[] })[] {
    const keys = new Set(list.map((e) => e.key));
    const inside = (e: T) =>
        isFolded(e, e.offer.package) && keys.has(e.offer.package!);
    return list
        .filter((e) => !inside(e))
        .map((e) => ({
            ...e,
            parts: list.filter((p) => p.offer.package === e.key),
        }));
}

/** The part's name inside its package: "MCP: gelen kutusu" → "Gelen kutusu". */
export function partName(name: string, locale: string): string {
    const short = name.replace(/^[^:]{1,40}?\s*:\s+/, '');
    return short.charAt(0).toLocaleUpperCase(locale) + short.slice(1);
}

/** One row of a package page. */
export type PackageRow = {
    key: string;
    installed: boolean;
    offer: Offer & { requires: string[] };
};

/**
 * What a member can do with a row by checking it: install it (the plan
 * includes it or the workspace has a right to it) or buy it (sold on the
 * plan); null: nothing.
 */
export type RowMode = 'install' | 'buy' | null;

/** The rows' modes. An install whose requirement is neither installed nor
 * installable here is not offered (see missingFor). */
export function rowModes(rows: readonly PackageRow[]): Map<string, RowMode> {
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const entitled = (r: PackageRow) =>
        r.offer.state === 'included' || r.offer.state === 'owned';
    const installable = (r: PackageRow, seen: string[] = []): boolean =>
        entitled(r) &&
        r.offer.requires.every((k) => {
            const need = byKey.get(k);
            if (!need || seen.includes(k)) return false;
            return need.installed || installable(need, [...seen, r.key]);
        });
    return new Map(
        rows.map((r) => {
            if (r.offer.state === 'purchasable' && canBuy(r.offer))
                return [r.key, 'buy'];
            if (!r.installed && installable(r)) return [r.key, 'install'];
            return [r.key, null];
        }),
    );
}

/** The rows without the requirements that are installed already (outside
 * the package too): those hold nothing back. One of the package that has
 * to be bought again stays, so buying a part buys it as well. */
export function dropInstalled(
    rows: readonly PackageRow[],
    installed: ReadonlySet<string>,
): PackageRow[] {
    const sold = new Set(
        rows.filter((r) => r.offer.state === 'purchasable').map((r) => r.key),
    );
    return rows.map((r) => ({
        ...r,
        offer: {
            ...r.offer,
            requires: r.offer.requires.filter(
                (k) => !installed.has(k) || sold.has(k),
            ),
        },
    }));
}

/** The requirements outside the package an entitled row still waits for. */
export function missingFor(
    row: PackageRow,
    rows: readonly PackageRow[],
): string[] {
    if (row.installed) return [];
    return row.offer.requires.filter((k) => !rows.some((r) => r.key === k));
}

/**
 * The selection after checking or unchecking key: checking a row checks
 * the selectable rows it requires; unchecking one unchecks those that
 * require it.
 */
export function toggleRow(
    rows: readonly PackageRow[],
    modes: ReadonlyMap<string, RowMode>,
    selected: ReadonlySet<string>,
    key: string,
    on: boolean,
): Set<string> {
    const next = new Set(selected);
    const visit = (k: string) => {
        if (on ? next.has(k) : !next.has(k)) return;
        if (on) {
            if (!modes.get(k)) return;
            next.add(k);
            rows.find((r) => r.key === k)?.offer.requires.forEach(visit);
        } else {
            next.delete(k);
            for (const r of rows)
                if (r.offer.requires.includes(k)) visit(r.key);
        }
    };
    visit(key);
    return next;
}

/** The keys in the order they can be installed or bought: each after the
 * ones it requires. Removing goes the other way round. */
export function inOrder(
    rows: readonly PackageRow[],
    keys: ReadonlySet<string>,
): string[] {
    const out: string[] = [];
    const visit = (k: string, seen: string[]) => {
        if (out.includes(k) || seen.includes(k)) return;
        const row = rows.find((r) => r.key === k);
        if (!row) return;
        for (const need of row.offer.requires) visit(need, [...seen, k]);
        if (keys.has(k)) out.push(k);
    };
    for (const r of rows) visit(r.key, []);
    return out;
}
