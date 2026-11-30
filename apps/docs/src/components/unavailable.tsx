import { MessoraDocsLogo } from './messora-logo';

/** Shown instead of the reference while the API cannot be reached. */
export function Unavailable() {
    return (
        <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-24 text-center">
            <MessoraDocsLogo />
            <div className="flex max-w-md flex-col gap-2">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                    The API reference is unavailable
                </h1>
                <p className="text-fd-muted-foreground">
                    The reference is loaded from the API, which cannot be
                    reached right now. Please try again in a few minutes.
                </p>
            </div>
        </main>
    );
}
