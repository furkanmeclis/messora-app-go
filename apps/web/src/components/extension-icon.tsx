import { Puzzle } from 'lucide-react';
import { iconSrc } from '@/lib/market';
import { cn } from '@/lib/utils';

/** An extension's icon (its own SVG as an image), or a generic one. */
export function ExtensionIcon({
    svg,
    className,
}: {
    svg: string | null | undefined;
    className?: string;
}) {
    const src = iconSrc(svg);
    return (
        <span
            className={cn(
                'flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted',
                className,
            )}
        >
            {src ? (
                // eslint-disable-next-line @next/next/no-img-element -- an inline SVG data URL
                <img src={src} alt="" className="size-full" />
            ) : (
                <Puzzle className="size-1/2 text-muted-foreground" />
            )}
        </span>
    );
}
