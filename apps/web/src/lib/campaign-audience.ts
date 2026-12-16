/** An audience a link to the campaign wizard can choose beforehand. */
export type PresetAudience = { kind: 'group' | 'segment'; id: string };

/**
 * The audience of /campaigns/new?group=<id> or ?segment=<id>, when the
 * wizard offers it: an id that is unknown, deleted or of a list the user
 * may not read (null) chooses nothing.
 */
export function presetAudience(
    ids: { group?: string; segment?: string },
    lists: {
        groups: { id: string }[] | null;
        segments: { id: string }[] | null;
    },
): PresetAudience | null {
    if (ids.group && lists.groups?.some((g) => g.id === ids.group))
        return { kind: 'group', id: ids.group };
    if (ids.segment && lists.segments?.some((s) => s.id === ids.segment))
        return { kind: 'segment', id: ids.segment };
    return null;
}
