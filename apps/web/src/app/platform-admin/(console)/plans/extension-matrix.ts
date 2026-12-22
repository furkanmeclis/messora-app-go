/**
 * The plan × extension matrix editor's model: rows grouped by package (a
 * sub-extension under its main), which cells may be chosen, and the
 * PATCH of the changed cells. Kept free of React so it is unit tested.
 */

export type Cell = 'included' | 'purchasable' | 'hidden';

export const CELLS: readonly Cell[] = ['included', 'purchasable', 'hidden'];

export type MatrixExtension = {
    key: string;
    name: string;
    /** A sub-extension's main extension. */
    package?: string;
    requires: string[];
    /** No price (pricing model free): hidden rather than sold. */
    free?: boolean;
};

export type MatrixRow = {
    key: string;
    name: string;
    /** 1 for a sub-extension shown under its main. */
    depth: 0 | 1;
    requires: string[];
    /** No price (pricing model free). */
    free: boolean;
};

/** What the editor reads of a platform extension (PlatformExtension). */
export type MatrixSource = {
    key: string;
    name: string;
    package?: string;
    requires: string[];
    pricing: { model: string };
};

/**
 * The matrix's extensions: only those with a cell in the plan's matrix
 * row (the GET answers one per live manifest), in list order, with their
 * requirements, package and whether they are free.
 */
export function matrixExtensions(
    list: readonly MatrixSource[],
    rules: Readonly<Record<string, unknown>>,
): MatrixExtension[] {
    return list
        .filter((e) => Object.hasOwn(rules, e.key))
        .map((e) => ({
            key: e.key,
            name: e.name,
            package: e.package,
            requires: e.requires,
            free: e.pricing.model === 'free',
        }));
}

const byName = (a: MatrixExtension, b: MatrixExtension) =>
    a.name.localeCompare(b.name) || a.key.localeCompare(b.key);

/**
 * The rows: main extensions by name, each followed by its sub-extensions
 * (indented). A sub-extension whose main is not listed is a main row.
 */
export function matrixRows(list: readonly MatrixExtension[]): MatrixRow[] {
    const keys = new Set(list.map((e) => e.key));
    const isSub = (e: MatrixExtension) =>
        !!e.package && e.package !== e.key && keys.has(e.package);
    const out: MatrixRow[] = [];
    for (const main of list.filter((e) => !isSub(e)).sort(byName)) {
        out.push({
            key: main.key,
            name: main.name,
            depth: 0,
            requires: main.requires,
            free: !!main.free,
        });
        for (const sub of list
            .filter((e) => isSub(e) && e.package === main.key)
            .sort(byName)) {
            out.push({
                key: sub.key,
                name: sub.name,
                depth: 1,
                requires: sub.requires,
                free: !!sub.free,
            });
        }
    }
    return out;
}

/**
 * Whether "included" may not be chosen for row: an extension it requires
 * is hidden on the plan (the API refuses it, spec §5.1).
 */
export function includedDisabled(
    row: Pick<MatrixRow, 'requires'>,
    cells: Readonly<Record<string, Cell>>,
): boolean {
    return row.requires.some((r) => cells[r] === 'hidden');
}

/**
 * Sets one cell. Hiding an extension moves the cells that require it out
 * of included, so the row stays valid: a free one (nothing to sell) to
 * hidden, which in turn moves its own dependents; a priced one to
 * purchasable.
 */
export function setCell(
    cells: Readonly<Record<string, Cell>>,
    rows: readonly MatrixRow[],
    key: string,
    value: Cell,
): Record<string, Cell> {
    const next: Record<string, Cell> = { ...cells, [key]: value };
    const hidden = value === 'hidden' ? [key] : [];
    while (hidden.length > 0) {
        const h = hidden.pop()!;
        for (const r of rows) {
            if (!r.requires.includes(h) || next[r.key] !== 'included') {
                continue;
            }
            next[r.key] = r.free ? 'hidden' : 'purchasable';
            if (r.free) hidden.push(r.key);
        }
    }
    return next;
}

/** The cells that differ from base (the PATCH's rules). */
export function matrixPatch(
    base: Readonly<Record<string, Cell>>,
    draft: Readonly<Record<string, Cell>>,
): Record<string, Cell> {
    const out: Record<string, Cell> = {};
    for (const [k, v] of Object.entries(draft)) {
        if (base[k] !== v) out[k] = v;
    }
    return out;
}

/** Companies given a grace right and those it applied to at once. */
export function graceTotals(
    grace: readonly { granted: number; applied_now: number }[],
): { granted: number; appliedNow: number } {
    return grace.reduce(
        (s, g) => ({
            granted: s.granted + g.granted,
            appliedNow: s.appliedNow + g.applied_now,
        }),
        { granted: 0, appliedNow: 0 },
    );
}
