/**
 * Markdown in and out of the rich-text editor: pure helpers that clean the
 * serializer's output and make deserialized nodes safe (no unsafe links,
 * images only when allowed, no raw HTML). The unit tests run them under
 * node --test.
 */

import { safeHref, safeImageSrc } from '../../lib/markdown.ts';

type Node = { [key: string]: unknown; children?: Node[]; text?: string };

/** The stored form of the editor's Markdown. */
export function cleanMarkdown(md: string): string {
    return (
        md
            .replace(/\r\n?/g, '\n')
            // Empty paragraphs are written as a zero-width space.
            .replace(/^[ \t]*​[ \t]*$/gm, '')
            .replace(/[ \t]+$/gm, '')
            .replace(/\n{3,}/g, '\n\n')
            .trim()
    );
}

/** Applies fn to the Markdown outside code blocks and inline code. */
function outsideCode(md: string, fn: (s: string) => string): string {
    let fence: string | null = null;
    return md
        .split('\n')
        .map((line) => {
            const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
            if (mark && (fence === null || mark.startsWith(fence))) {
                fence = fence === null ? mark : null;
                return line;
            }
            if (fence !== null) return line;
            return line
                .split(/(`+[^`]*`+)/)
                .map((part, i) => (i % 2 ? part : fn(part)))
                .join('');
        })
        .join('\n');
}

/**
 * The editor's Markdown for a reader that takes it as text (an AI's
 * instructions): line breaks without a backslash and no escapes where the
 * character means nothing there, so `<rules>`, `[stock]` and `5 * 3` stay
 * as the member wrote them. Read back, it is the same content.
 */
export function plainMarkdown(md: string): string {
    return outsideCode(md, (s) =>
        s
            .replace(/\\</g, '<')
            .replace(/\\\[([^\]]*)\](?![(:[])/g, '[$1]')
            .replace(/(^|\s)\\\*(?=\s)/g, (all, before: string, at: number) =>
                // At a line's start it would be a list.
                at === 0 && before === '' ? all : `${before}*`,
            )
            .replace(/\\$/, ''),
    );
}

/** Such a text made ready to read: an HTML comment stays as text. */
export function readPlain(md: string): string {
    return outsideCode(md, (s) => s.replace(/<!--/g, '<!\\--'));
}

/** The longest text the visual editor opens: reading more freezes the page. */
export const VISUAL_LIMIT = 15_000;

const text = (nodes: Node[] | undefined): string =>
    (nodes ?? [])
        .map((n) => (typeof n.text === 'string' ? n.text : text(n.children)))
        .join('');

/**
 * Makes deserialized nodes safe for the editor: links keep only http(s)
 * and mailto addresses (else their text stays), images stay only when
 * allowed and https (else they become a link to the address), headings
 * deeper than 3 become level 3 and raw HTML becomes plain text.
 */
export function sanitizeNodes(
    nodes: Node[],
    opts: { allowImages?: boolean } = {},
): Node[] {
    const out: Node[] = [];
    const inline = nodes.some((n) => typeof n.text === 'string');
    for (const n of nodes) {
        if (typeof n.text === 'string') {
            if (n.rawHtml) {
                const { rawHtml: _drop, ...rest } = n;
                void _drop;
                out.push(rest);
            } else out.push(n);
            continue;
        }
        const children = sanitizeNodes(n.children ?? [], opts);
        const type = String(n.type ?? '');
        if (type === 'a') {
            const href = safeHref(String(n.url ?? ''));
            if (href) out.push({ ...n, url: href, children });
            else out.push(...(children.length ? children : [{ text: '' }]));
            continue;
        }
        if (type === 'img') {
            const url = String(n.url ?? '');
            const alt = text(n.caption as Node[] | undefined) || text(children);
            const src = opts.allowImages ? safeImageSrc(url) : null;
            if (src) {
                out.push({
                    type: 'img',
                    url: src,
                    caption: [{ text: alt }],
                    children: [{ text: '' }],
                });
                continue;
            }
            const href = safeHref(url);
            const link: Node[] = href
                ? [
                      { text: '' },
                      {
                          type: 'a',
                          url: href,
                          children: [{ text: alt || href }],
                      },
                      { text: '' },
                  ]
                : [{ text: alt }];
            if (inline) out.push(...link);
            else out.push({ type: 'p', children: link });
            continue;
        }
        if (/^h[4-6]$/.test(type)) {
            out.push({ ...n, type: 'h3', children });
            continue;
        }
        out.push({ ...n, children });
    }
    return out;
}
