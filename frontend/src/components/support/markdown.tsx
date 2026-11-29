import { Fragment } from 'react';
import { Check } from 'lucide-react';
import { parseMarkdown, type Block, type Inline } from '@/lib/markdown';
import { cn } from '@/lib/utils';

function InlineNodes({ nodes }: { nodes: Inline[] }) {
    return (
        <>
            {nodes.map((n, i) => {
                switch (n.t) {
                    case 'text':
                        return <Fragment key={i}>{n.v}</Fragment>;
                    case 'br':
                        return <br key={i} />;
                    case 'code':
                        return (
                            <code
                                key={i}
                                className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]"
                            >
                                {n.v}
                            </code>
                        );
                    case 'strong':
                        return (
                            <strong key={i} className="font-semibold">
                                <InlineNodes nodes={n.c} />
                            </strong>
                        );
                    case 'em':
                        return (
                            <em key={i}>
                                <InlineNodes nodes={n.c} />
                            </em>
                        );
                    case 'del':
                        return (
                            <del key={i} className="text-muted-foreground">
                                <InlineNodes nodes={n.c} />
                            </del>
                        );
                    case 'link':
                        return (
                            <a
                                key={i}
                                href={n.href}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                className="font-medium break-all text-primary underline underline-offset-2"
                            >
                                <InlineNodes nodes={n.c} />
                            </a>
                        );
                    case 'img':
                        return (
                            // An https image the author linked (allowImages).
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                key={i}
                                src={n.src}
                                alt={n.alt}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="inline-block max-h-40 max-w-full rounded align-middle"
                            />
                        );
                }
            })}
        </>
    );
}

function Blocks({ blocks }: { blocks: Block[] }) {
    return (
        <>
            {blocks.map((b, i) => {
                switch (b.t) {
                    case 'p':
                        return (
                            <p key={i}>
                                <InlineNodes nodes={b.c} />
                            </p>
                        );
                    case 'h':
                        return (
                            <p
                                key={i}
                                className={cn(
                                    'font-semibold',
                                    b.level === 1 && 'text-base',
                                )}
                            >
                                <InlineNodes nodes={b.c} />
                            </p>
                        );
                    case 'ul':
                    case 'ol': {
                        const List = b.t;
                        const tasks = b.items.some(
                            (it) => it.checked !== undefined,
                        );
                        return (
                            <List
                                key={i}
                                start={b.t === 'ol' ? b.start : undefined}
                                className={cn(
                                    'grid gap-1',
                                    tasks
                                        ? 'pl-1'
                                        : b.t === 'ul'
                                          ? 'list-disc pl-5'
                                          : 'list-decimal pl-5',
                                )}
                            >
                                {b.items.map((it, j) => (
                                    <li
                                        key={j}
                                        className={cn(
                                            it.checked !== undefined &&
                                                'flex list-none items-start gap-2',
                                        )}
                                    >
                                        {it.checked !== undefined && (
                                            <span
                                                role="checkbox"
                                                aria-checked={it.checked}
                                                aria-disabled
                                                className={cn(
                                                    'mt-1.5 flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border',
                                                    it.checked &&
                                                        'border-primary bg-primary text-primary-foreground',
                                                )}
                                            >
                                                {it.checked && (
                                                    <Check className="size-3" />
                                                )}
                                            </span>
                                        )}
                                        <div
                                            className={cn(
                                                'grid min-w-0 gap-1',
                                                it.checked &&
                                                    'text-muted-foreground line-through',
                                            )}
                                        >
                                            <span>
                                                <InlineNodes nodes={it.c} />
                                            </span>
                                            {it.sub && (
                                                <Blocks blocks={it.sub} />
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </List>
                        );
                    }
                    case 'quote':
                        return (
                            <blockquote
                                key={i}
                                className="grid gap-2 border-l-2 pl-3 text-muted-foreground"
                            >
                                <Blocks blocks={b.c} />
                            </blockquote>
                        );
                    case 'pre':
                        return (
                            <pre
                                key={i}
                                className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs"
                            >
                                {b.v}
                            </pre>
                        );
                    case 'hr':
                        return <hr key={i} className="my-1 border-border" />;
                    case 'table':
                        return (
                            <div key={i} className="overflow-x-auto">
                                <table className="w-full border-collapse text-left text-sm">
                                    <thead>
                                        <tr>
                                            {b.head.map((c, k) => (
                                                <th
                                                    key={k}
                                                    style={{
                                                        textAlign:
                                                            b.align[k] ??
                                                            undefined,
                                                    }}
                                                    className="border bg-muted/50 px-2 py-1 font-semibold"
                                                >
                                                    <InlineNodes nodes={c} />
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {b.rows.map((r, j) => (
                                            <tr key={j}>
                                                {r.map((c, k) => (
                                                    <td
                                                        key={k}
                                                        style={{
                                                            textAlign:
                                                                b.align[k] ??
                                                                undefined,
                                                        }}
                                                        className="border px-2 py-1 align-top"
                                                    >
                                                        <InlineNodes
                                                            nodes={c}
                                                        />
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        );
                }
            })}
        </>
    );
}

/**
 * Renders a safe subset of Markdown as React elements (never as HTML):
 * paragraphs, headings, nested and task lists, quotes, code, rules,
 * tables, bold, italic, strikethrough and http(s)/mailto links. Images
 * (https only) appear only with `allowImages`; otherwise they are links.
 */
export function Markdown({
    text,
    className,
    allowImages = false,
}: {
    text: string;
    className?: string;
    allowImages?: boolean;
}) {
    const blocks = parseMarkdown(text, { images: allowImages });
    return (
        <div
            className={cn(
                'grid gap-2 text-sm leading-6 break-words',
                className,
            )}
        >
            <Blocks blocks={blocks} />
        </div>
    );
}
