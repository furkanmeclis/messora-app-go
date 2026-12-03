import type { Metadata } from 'next';
import { NotFoundPage } from '@/components/not-found';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getT())('common.notFound.title') };
}

/** An address no route answers. */
export default function NotFound() {
    return (
        <main className="flex min-h-svh items-center justify-center">
            <NotFoundPage />
        </main>
    );
}
