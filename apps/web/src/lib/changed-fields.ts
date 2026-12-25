/**
 * The fields of next that differ from base, for a PATCH: a save must not put
 * back what somebody else changed in the meantime in fields this person
 * never touched. Fields in together only make sense as a set, so one change
 * sends them all.
 */
export function changedFields<T extends object>(
    base: T | null,
    next: T,
    together: (keyof T)[] = [],
): Partial<T> {
    if (!base) return next;
    const differs = (k: keyof T) =>
        JSON.stringify(base[k]) !== JSON.stringify(next[k]);
    const set = together.some(differs);
    return Object.fromEntries(
        Object.entries(next).filter(([k]) =>
            together.includes(k as keyof T) ? set : differs(k as keyof T),
        ),
    ) as Partial<T>;
}
