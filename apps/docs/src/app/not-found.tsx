import Link from 'next/link';
import { MessoraDocsLogo } from '@/components/messora-logo';

export default function NotFound() {
    return (
        <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-24 text-center">
            <MessoraDocsLogo />
            <div className="flex max-w-md flex-col gap-2">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    Page not found
                </h1>
                <p className="text-fd-muted-foreground">
                    This page is not part of the API reference.
                </p>
            </div>
            <Link
                href="/api"
                className="rounded-lg bg-fd-primary px-3 py-2 text-sm font-medium text-fd-primary-foreground"
            >
                Back to the reference
            </Link>
        </main>
    );
}
