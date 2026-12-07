/** s with every RegExp metacharacter escaped, for use inside new RegExp(). */
export function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
