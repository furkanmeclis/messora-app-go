import { Fragment } from 'react';
import { parseMarkdown, type Inline } from '@/lib/support';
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
                }
            })}
        </>
    );
}

/**
 * Renders a safe subset of Markdown as React elements (never as HTML):
 * paragraphs, headings, lists, quotes, code, bold, italic and http(s) links.
 */
export function Markdown({
    text,
    className,
}: {
    text: string;
    className?: string;
}) {
    const blocks = parseMarkdown(text);
    return (
        <div
            className={cn(
                'grid gap-2 text-sm leading-6 break-words',
                className,
            )}
        >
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
                        return (
                            <List
                                key={i}
                                className={cn(
                                    'grid gap-1 pl-5',
                                    b.t === 'ul' ? 'list-disc' : 'list-decimal',
                                )}
                            >
                                {b.items.map((it, j) => (
                                    <li key={j}>
                                        <InlineNodes nodes={it} />
                                    </li>
                                ))}
                            </List>
                        );
                    }
                    case 'quote':
                        return (
                            <blockquote
                                key={i}
                                className="border-l-2 pl-3 text-muted-foreground"
                            >
                                <InlineNodes nodes={b.c} />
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
                }
            })}
        </div>
    );
}
