import { Skeleton } from '@/components/ui/skeleton';

/** Google may take a few seconds. */
export default function Loading() {
    return (
        <div className="grid gap-6" aria-busy>
            <div className="flex items-center gap-4">
                <Skeleton className="size-11 rounded-2xl" />
                <Skeleton className="h-8 w-56" />
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {Array.from({ length: 4 }, (_, i) => (
                    <Skeleton key={i} className="h-28 rounded-xl" />
                ))}
            </div>
            <Skeleton className="h-72 rounded-xl" />
        </div>
    );
}
