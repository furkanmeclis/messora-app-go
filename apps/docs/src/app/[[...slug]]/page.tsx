import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import defaultMdxComponents from 'fumadocs-ui/mdx';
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
import { requestHost, requestOrigin } from '@/lib/host';
import { getReference, type Reference } from '@/lib/source';

type Props = { params: Promise<{ slug?: string[] }> };

/** The introduction's Markdown, highlighted like the operations' samples. */
const markdown = createMarkdownRenderer({
    remarkPlugins: [remarkGfm, remarkHeading],
    rehypePlugins: [rehypeCode],
});

async function load(props: Props) {
    const { slug } = await props.params;
    let ref: Reference;
    try {
        ref = await getReference(await requestHost());
    } catch {
        return null; // the layout shows the error
    }
    const page = ref.source.getPage(slug);
    if (!page) notFound();
    return page;
}

export default async function Page(props: Props) {
    const page = await load(props);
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

/** The base path: canonical and Open Graph URLs are absolute. */
const BASE_PATH = '/docs/api';

const HOME_TITLE = 'Messora API reference';
const HOME_DESCRIPTION =
    'Send WhatsApp messages, manage contacts and audiences, run campaigns, work the shared inbox and receive webhooks with the Messora REST API: authentication, rate limits, errors and every operation with code samples.';

export async function generateMetadata(props: Props): Promise<Metadata> {
    const page = await load(props);
    if (!page) return { title: 'Unavailable' };
    // Every page but the home page stays out of search engines (the root
    // layout's default robots, plus X-Robots-Tag from next.config.ts).
    if (page.slugs.length > 0)
        return { title: page.data.title, description: page.data.description };

    const origin = await requestOrigin();
    const url = origin ? origin + BASE_PATH : undefined;
    const image = origin
        ? {
              url: `${origin}${BASE_PATH}/og.png`,
              width: 1200,
              height: 630,
              alt: HOME_TITLE,
          }
        : undefined;
    return {
        title: { absolute: HOME_TITLE },
        description: HOME_DESCRIPTION,
        robots: { index: true, follow: true },
        alternates: url ? { canonical: url } : undefined,
        openGraph: {
            type: 'website',
            locale: 'en_US',
            siteName: 'Messora',
            title: HOME_TITLE,
            description: HOME_DESCRIPTION,
            url,
            images: image ? [image] : undefined,
        },
        twitter: {
            card: 'summary_large_image',
            title: HOME_TITLE,
            description: HOME_DESCRIPTION,
            images: image ? [image.url] : undefined,
        },
    };
}
