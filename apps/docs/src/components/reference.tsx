import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { BookOpen, Handshake } from 'lucide-react';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import {
    DocsBody,
    DocsDescription,
    DocsPage,
    DocsTitle,
} from 'fumadocs-ui/layouts/docs/page';
import { createMarkdownRenderer } from 'fumadocs-core/content/md';
import {
    rehypeCode,
    remarkGfm,
    remarkHeading,
} from 'fumadocs-core/mdx-plugins';
import { OpenAPIPage } from '@/components/api-page';
import { MessoraDocsLogo } from '@/components/messora-logo';
import { SidebarFooter } from '@/components/sidebar-footer';
import { Unavailable } from '@/components/unavailable';
import { requestHost, requestOrigin } from '@/lib/host';
import { BASE_PATH, SECTIONS, type Section } from '@/lib/sections';
import { getReference, type Reference } from '@/lib/source';
import { partnerGuides } from '@/content/partner-guides';

export type PageProps = { params: Promise<{ slug?: string[] }> };

/** The sidebar's switch between the two references. */
const TABS = [
    {
        ...SECTIONS.api.tab,
        url: SECTIONS.api.route,
        icon: <BookOpen />,
    },
    {
        ...SECTIONS.partner.tab,
        url: SECTIONS.partner.route,
        icon: <Handshake />,
    },
];

/** The layout of a reference: its own navigation, logo and switch. */
export async function ReferenceLayout({
    section,
    children,
}: {
    section: Section;
    children: ReactNode;
}) {
    let ref: Reference;
    try {
        ref = await getReference(section, await requestHost());
    } catch (err) {
        console.error('API reference: the document could not be loaded', err);
        return <Unavailable />;
    }
    return (
        <DocsLayout
            tree={ref.source.getPageTree()}
            nav={{
                title: <MessoraDocsLogo badge={SECTIONS[section].badge} />,
                url: SECTIONS[section].route,
            }}
            tabs={TABS}
            themeSwitch={{ enabled: false }}
            sidebar={{ footer: <SidebarFooter /> }}
        >
            {children}
        </DocsLayout>
    );
}

/** Markdown pages, highlighted like the operations' samples. */
const markdown = createMarkdownRenderer({
    remarkPlugins: [remarkGfm, remarkHeading],
    rehypePlugins: [rehypeCode],
});

/**
 * The Partner API used to be a section of the main reference
 * (/docs/api/partner-api/…); its old addresses lead to the same page in
 * its own reference.
 */
async function legacyPartnerURL(slug: string[]): Promise<string> {
    const home = SECTIONS.partner.route;
    const [first, second] = slug.slice(1);
    if (!first || first === 'overview') return home;
    if (partnerGuides.some((g) => g.slug === first))
        return `${home}/guides/${first}`;
    if (first === 'partner' && second) {
        try {
            const ref = await getReference('partner', await requestHost());
            const name = second
                .replace(/^partner-/, '')
                .replace(/-partner(?=-|$)/, '');
            const page = ref.source
                .getPages()
                .find((p) => p.slugs[0] !== 'guides' && p.slugs.at(-1) === name);
            if (page) return page.url;
        } catch {
            // The reference's home page explains that it is unavailable.
        }
    }
    return home;
}

async function load(section: Section, props: PageProps) {
    const { slug = [] } = await props.params;
    if (section === 'api' && slug[0] === 'partner-api')
        permanentRedirect(await legacyPartnerURL(slug));
    let ref: Reference;
    try {
        ref = await getReference(section, await requestHost());
    } catch {
        return null; // the layout shows the error
    }
    const page = ref.source.getPage(slug);
    if (!page) notFound();
    return page;
}

/** A page of a reference: an operation, a guide or the introduction. */
export async function ReferencePage({
    section,
    ...props
}: PageProps & { section: Section }) {
    const page = await load(section, props);
    if (!page) return null;

    if (page.type === 'openapi') {
        return (
            <DocsPage full toc={page.data.toc}>
                <DocsTitle>{page.data.title}</DocsTitle>
                <DocsBody>
                    <OpenAPIPage {...page.data.getOpenAPIPageProps()} />
                </DocsBody>
            </DocsPage>
        );
    }

    return (
        <DocsPage toc={page.data.toc}>
            <DocsTitle>{page.data.title}</DocsTitle>
            {page.data.description ? (
                <DocsDescription>{page.data.description}</DocsDescription>
            ) : null}
            <DocsBody>
                <markdown.MarkdownServer components={defaultMdxComponents}>
                    {page.data.body}
                </markdown.MarkdownServer>
            </DocsBody>
        </DocsPage>
    );
}

/**
 * Metadata of a reference's pages. Only each reference's home page is
 * indexed (the root layout's default robots, plus X-Robots-Tag from
 * next.config.ts for the pages below it).
 */
export async function referenceMetadata(
    section: Section,
    props: PageProps,
): Promise<Metadata> {
    const page = await load(section, props);
    const info = SECTIONS[section];
    if (!page) return { title: 'Unavailable' };
    if (page.slugs.length > 0)
        return {
            title: { absolute: `${page.data.title} · ${info.titleSuffix}` },
            description: page.data.description,
        };

    const origin = await requestOrigin();
    const url = origin ? `${origin}${BASE_PATH}${info.route}` : undefined;
    const image = origin
        ? {
              url: `${origin}${BASE_PATH}/og.png`,
              width: 1200,
              height: 630,
              alt: info.title,
          }
        : undefined;
    return {
        title: { absolute: info.title },
        description: info.description,
        robots: { index: true, follow: true },
        alternates: url ? { canonical: url } : undefined,
        openGraph: {
            type: 'website',
            locale: 'en_US',
            siteName: 'Messora',
            title: info.title,
            description: info.description,
            url,
            images: image ? [image] : undefined,
        },
        twitter: {
            card: 'summary_large_image',
            title: info.title,
            description: info.description,
            images: image ? [image.url] : undefined,
        },
    };
}
