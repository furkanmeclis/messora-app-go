import { Fragment, type ReactNode } from 'react';

/**
 * A small Markdown renderer for extension guides: headings, paragraphs,
 * lists, tables, emphasis, inline code and links. It builds React elements
 * (never HTML strings), so a guide cannot inject markup; links open only
 * http(s) addresses and panel paths.
 */
export function Markdown({ source }: { source: string }) {
    return <div className="space-y-4 text-sm leading-6">{blocks(source)}</div>;
}

type Block =
    | { kind: 'heading'; level: number; text: string }
    | { kind: 'paragraph'; text: string }
    | { kind: 'list'; ordered: boolean; items: string[] }
    | { kind: 'table'; head: string[]; rows: string[][] };

const cells = (line: string) =>
    line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => c.trim());

function parse(source: string): Block[] {
    const lines = source.replace(/\r\n/g, '\n').split('\n');
    const out: Block[] = [];
    let i = 0;
    while (i < lines.length) {
        const line = lines[i]!;
        if (!line.trim()) {
            i++;
            continue;
        }
        const h = /^(#{1,4})\s+(.*)$/.exec(line);
        if (h) {
            out.push({ kind: 'heading', level: h[1]!.length, text: h[2]! });
            i++;
            continue;
        }
        if (
            line.trim().startsWith('|') &&
            /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? '')
        ) {
            const head = cells(line);
            const rows: string[][] = [];
            i += 2;
            while (i < lines.length && lines[i]!.trim().startsWith('|')) {
                rows.push(cells(lines[i]!));
                i++;
            }
            out.push({ kind: 'table', head, rows });
            continue;
        }
        const li = /^\s*([-*]|\d+\.)\s+(.*)$/.exec(line);
        if (li) {
            const ordered = /\d/.test(li[1]!);
            const items: string[] = [];
            while (i < lines.length) {
                const m = /^\s*([-*]|\d+\.)\s+(.*)$/.exec(lines[i]!);
                if (m) {
                    items.push(m[2]!);
                } else if (/^\s{2,}\S/.test(lines[i]!) && items.length) {
                    items[items.length - 1] += ` ${lines[i]!.trim()}`;
                } else {
                    break;
                }
                i++;
            }
            out.push({ kind: 'list', ordered, items });
            continue;
        }
        const para: string[] = [];
        while (
            i < lines.length &&
            lines[i]!.trim() &&
            !/^(#{1,4})\s/.test(lines[i]!) &&
            !/^\s*([-*]|\d+\.)\s/.test(lines[i]!) &&
            !lines[i]!.trim().startsWith('|')
        ) {
            para.push(lines[i]!.trim());
            i++;
        }
        out.push({ kind: 'paragraph', text: para.join(' ') });
    }
    return out;
}

function safeHref(href: string): string | null {
    if (/^https?:\/\//i.test(href)) return href;
    if (href.startsWith('/') && !href.startsWith('//')) return href;
    return null;
}

const INLINE =
    /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*|(?<![\p{L}\p{N}_])_[^_]+_(?![\p{L}\p{N}_]))|(\[[^\]]+\]\([^)\s]+\))/gu;

function inline(text: string): ReactNode[] {
    const out: ReactNode[] = [];
    let last = 0;
    let n = 0;
    for (const m of text.matchAll(INLINE)) {
        const at = m.index ?? 0;
        if (at > last) out.push(text.slice(last, at));
        const tok = m[0];
        const key = n++;
        if (m[1]) {
            out.push(
                <code
                    key={key}
                    className="rounded bg-muted px-1 py-0.5 font-mono text-xs"
                >
                    {tok.slice(1, -1)}
                </code>,
            );
        } else if (m[2]) {
            out.push(<strong key={key}>{inline(tok.slice(2, -2))}</strong>);
        } else if (m[3]) {
            out.push(<em key={key}>{inline(tok.slice(1, -1))}</em>);
        } else {
            const l = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok)!;
            const href = safeHref(l[2]!);
            out.push(
                href ? (
                    <a
                        key={key}
                        href={href}
                        className="text-primary underline underline-offset-2"
                        {...(href.startsWith('/')
                            ? {}
                            : { target: '_blank', rel: 'noopener noreferrer' })}
                    >
                        {l[1]}
                    </a>
                ) : (
                    <Fragment key={key}>{l[1]}</Fragment>
                ),
            );
        }
        last = at + tok.length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
}

function blocks(source: string): ReactNode[] {
    return parse(source).map((b, i) => {
        switch (b.kind) {
            case 'heading': {
                const cls =
                    b.level === 1
                        ? 'text-xl font-semibold'
                        : b.level === 2
                          ? 'pt-2 text-base font-semibold'
                          : 'text-sm font-semibold';
                const Tag = (['h2', 'h3', 'h4', 'h5'] as const)[b.level - 1]!;
                return (
                    <Tag key={i} className={cls}>
                        {inline(b.text)}
                    </Tag>
                );
            }
            case 'paragraph':
                return <p key={i}>{inline(b.text)}</p>;
            case 'list': {
                const Tag = b.ordered ? 'ol' : 'ul';
                return (
                    <Tag
                        key={i}
                        className={
                            b.ordered
                                ? 'list-decimal space-y-1 pl-5'
                                : 'list-disc space-y-1 pl-5'
                        }
                    >
                        {b.items.map((it, j) => (
                            <li key={j}>{inline(it)}</li>
                        ))}
                    </Tag>
                );
            }
            case 'table':
                return (
                    <div key={i} className="overflow-x-auto rounded-lg border">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-muted/50">
                                <tr>
                                    {b.head.map((c, j) => (
                                        <th
                                            key={j}
                                            className="px-3 py-2 font-medium"
                                        >
                                            {inline(c)}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {b.rows.map((r, j) => (
                                    <tr key={j} className="border-t">
                                        {r.map((c, k) => (
                                            <td
                                                key={k}
                                                className="px-3 py-2 align-top"
                                            >
                                                {inline(c)}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                );
        }
    });
}
