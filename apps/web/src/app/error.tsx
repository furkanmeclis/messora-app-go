'use client';

import PanelError from './(panel)/error';

/**
 * Catches what the segments' own error pages cannot: a layout that fails
 * to render (the panel's layout reads the session and the settings).
 */
export default function AppError(props: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    return (
        <main className="flex min-h-svh items-center justify-center p-6">
            <PanelError {...props} />
        </main>
    );
}
