import type { ReactNode } from 'react';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { MessoraDocsLogo } from '@/components/messora-logo';
import { SidebarFooter } from '@/components/sidebar-footer';
import { Unavailable } from '@/components/unavailable';
import { requestHost } from '@/lib/host';
import { getReference, type Reference } from '@/lib/source';

export default async function Layout({ children }: { children: ReactNode }) {
    let ref: Reference;
    try {
        ref = await getReference(await requestHost());
    } catch (err) {
        console.error('API reference: the document could not be loaded', err);
        return <Unavailable />;
    }
    return (
        <DocsLayout
            tree={ref.source.getPageTree()}
            nav={{ title: <MessoraDocsLogo />, url: '/' }}
            themeSwitch={{ enabled: false }}
            sidebar={{ footer: <SidebarFooter /> }}
        >
            {children}
        </DocsLayout>
    );
}
