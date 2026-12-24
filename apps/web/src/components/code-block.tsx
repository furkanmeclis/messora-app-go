'use client';

import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import { cn } from '@/lib/utils';

/** Copies text and says so. */
export function useCopy() {
    const t = useT();
    return (text: string) =>
        void navigator.clipboard.writeText(text).then(
            () => toast.success(t('common.copied')),
            () => undefined,
        );
}

/** Code with its caption and a copy button; long lines and long files
 * scroll inside the block. */
export function CodeBlock({
    id,
    caption,
    code,
    className,
}: {
    id?: string;
    caption: string;
    code: string;
    className?: string;
}) {
    const t = useT();
    const copy = useCopy();
    return (
        <figure
            id={id}
            className={cn(
                'relative min-w-0 overflow-hidden rounded-lg border bg-muted/50',
                className,
            )}
        >
            <figcaption className="flex items-center justify-between gap-2 border-b px-3 py-1.5 text-xs text-muted-foreground">
                <span className="min-w-0 break-words">{caption}</span>
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    aria-label={`${t('common.copy')}: ${caption}`}
                    onClick={() => copy(code)}
                >
                    <Copy /> {t('common.copy')}
                </Button>
            </figcaption>
            <pre
                className="max-h-72 overflow-auto p-3 font-mono text-[11px] leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                tabIndex={0}
                aria-label={caption}
                role="region"
            >
                {code}
            </pre>
        </figure>
    );
}
