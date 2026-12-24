import { MessoraMark } from '@/components/messora-logo';

/** Messora's mark where a company has no logo of its own. */
export function BrandMark({ className }: { className?: string }) {
    return <MessoraMark className={className ?? 'size-9'} />;
}

export function Brand() {
    return (
        <div className="flex items-center gap-2">
            <BrandMark />
            <span className="text-lg font-semibold tracking-tight">
                Messora
            </span>
        </div>
    );
}
