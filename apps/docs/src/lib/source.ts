import {
    loader,
    type LoaderPlugin,
    type MetaData,
    type PageData,
    type Source,
} from 'fumadocs-core/source';
import { createFromSource } from 'fumadocs-core/search/server';
import { getTableOfContents } from 'fumadocs-core/content/toc';
import { structure } from 'fumadocs-core/mdx-plugins/remark-structure';
import { createOpenAPI } from 'fumadocs-openapi/server';
import type { TOCItemType } from 'fumadocs-core/toc';
import type { StructuredData } from 'fumadocs-core/mdx-plugins/remark-structure';
import { fetchSpec, type OpenAPIDocument } from './spec';
import { SECTIONS, type Section } from './sections';
import { partnerGuides, type Guide } from '@/content/partner-guides';

/** File and folder names: "Contacts & audiences" → contacts-and-audiences. */
export function slugify(name: string): string {
    return name
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

/** Page names from operation ids: ListConversationAIDrafts → list-conversation-ai-drafts. */
export function kebab(id: string): string {
    return id
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
        .toLowerCase();
}

/** Plain text from a Markdown description (cards and metadata show text). */
export function plain(md: string): string {
    return md
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
}

const plainDescriptions: LoaderPlugin = {
    name: 'messora:plain-descriptions',
    transformStorage({ storage }) {
        for (const [, file] of storage.files) {
            if (file.format !== 'page') continue;
            const data = file.data as { description?: unknown };
            if (typeof data.description === 'string')
                data.description = plain(data.description);
        }
    },
};

export type IntroData = {
    title: string;
    description: string;
    /** The introduction's Markdown after its first paragraph. */
    body: string;
    toc: TOCItemType[];
    structuredData: StructuredData;
};

/**
 * Links to the references in the API's Markdown are absolute (the document
 * is also read outside this app); inside it they become routes below the
 * base path, so they stay in the same tab and on the visitor's host.
 */
export function localLinks(md: string): string {
    return md.replace(
        /\]\(https?:\/\/[^/\s)]+\/docs\/(api|partner)(?=[/)#])/g,
        '](/$1',
    );
}

/**
 * The introduction page: the document's info.description (rendered by the
 * API from apps/backend/internal/platform/apidocs/intro.md or
 * partner_intro.md). Its first paragraph becomes the page description, the
 * rest the body.
 */
function intro(doc: OpenAPIDocument): IntroData {
    const md = localLinks((doc.info?.description ?? '').trim());
    const cut = md.search(/\n\s*\n/);
    const lead = cut === -1 ? md : md.slice(0, cut);
    const body = cut === -1 ? '' : md.slice(cut).trim();
    const looksLikeText = lead !== '' && !/^[#`|>-]/.test(lead);
    const description = looksLikeText ? plain(lead) : '';
    const rest = looksLikeText ? body : md;
    return {
        title: doc.info?.title ?? 'Messora API',
        description,
        body: rest,
        toc: getTableOfContents(rest),
        structuredData: structure(rest),
    };
}

/** The folder of the Partner API's guides: /docs/partner/guides/<slug>. */
const GUIDES = 'guides';

/**
 * A guide page, rendered and searched like the introduction. `{{BASE_URL}}`
 * in its Markdown becomes the document's API address.
 */
function guide(g: Guide, baseURL: string): IntroData {
    const body = g.body.replaceAll('{{BASE_URL}}', baseURL);
    return {
        title: g.title,
        description: g.description,
        body,
        toc: getTableOfContents(body),
        structuredData: structure(body),
    };
}

/**
 * The Partner API's tags and operations all carry "partner" (partner-
 * customers, listPartnerCustomers); inside its own reference the addresses
 * leave it out: /docs/partner/customers-and-credits/customers/list-customers.
 */
function withoutPartner(name: string): string {
    return name.replace(/^partner-/, '').replace(/-partner(?=-|$)/, '');
}

async function build(doc: OpenAPIDocument, section: Section) {
    const partner = section === 'partner';
    const slugs = partner ? (s: string) => withoutPartner(slugify(s)) : slugify;
    const openapi = createOpenAPI({
        input: { messora: () => doc as never },
    });
    const generated = await openapi.staticSource({
        groupBy: 'tag',
        per: 'operation',
        meta: { folderStyle: 'folder' },
        slugify: slugs,
        name(output) {
            const id =
                output.type === 'operation'
                    ? this.fromExtractedOperation(output.item)?.operation
                          .operationId
                    : undefined;
            if (!id) return slugify(output.info.title);
            return partner ? withoutPartner(kebab(id)) : kebab(id);
        },
    });
    // The navigation follows the document's own tag groups (x-tagGroups):
    // each group is a heading with its tags as folders below it, the
    // introduction first (in the Partner API, followed by its guides).
    const groups = doc['x-tagGroups'] ?? [];
    for (const file of generated.files) {
        if (file.type !== 'meta') continue;
        const data = file.data as { pages?: string[] };
        if (file.path === 'meta.json') {
            data.pages = [
                'index',
                ...(partner ? ['---Guides---', `...${GUIDES}`] : []),
                ...(groups.length
                    ? groups.flatMap((g) => [
                          `---${g.name}---`,
                          `...${slugs(g.name)}`,
                      ])
                    : (data.pages ?? [])),
            ];
            continue;
        }
        const group = groups.find(
            (g) => file.path === `${slugs(g.name)}/meta.json`,
        );
        if (group) data.pages = group.tags.map(slugs);
    }
    const files: Source<{
        pageData: PageData & IntroData;
        metaData: MetaData;
    }>['files'] = [{ type: 'page', path: 'index.json', data: intro(doc) }];
    if (partner) {
        const baseURL = doc.servers?.[0]?.url ?? '';
        for (const g of partnerGuides)
            files.push({
                type: 'page',
                path: `${GUIDES}/${g.slug}.json`,
                data: guide(g, baseURL),
            });
        files.push({
            type: 'meta',
            path: `${GUIDES}/meta.json`,
            data: { title: 'Guides', pages: partnerGuides.map((g) => g.slug) },
        });
    }
    const source = loader(
        {
            intro: { files },
            openapi: generated,
        },
        {
            baseUrl: SECTIONS[section].route,
            plugins: [openapi.loaderPlugin(), plainDescriptions],
        },
    );
    const search = createFromSource(source);
    return { source, search };
}

export type Reference = Awaited<ReturnType<typeof build>>;

/** How long a host's reference is served before the document is fetched again. */
const TTL_MS = 5 * 60_000;
/** References kept at once (per section: the shared host, workspace addresses). */
const MAX_HOSTS = 1000;

/** A failed first fetch is not retried for this long (the API is down). */
const RETRY_MS = 10_000;

type Entry = {
    at: number;
    value?: Reference;
    pending?: Promise<Reference>;
    failure?: { at: number; error: unknown };
};
const cache = new Map<string, Entry>();

function refresh(section: Section, host: string | null, entry: Entry) {
    entry.pending ??= fetchSpec(host, SECTIONS[section].specPath)
        .then((doc) => build(doc, section))
        .then(
            (value) => {
                entry.value = value;
                entry.at = Date.now();
                entry.failure = undefined;
                return value;
            },
            (error: unknown) => {
                entry.failure = { at: Date.now(), error };
                throw error;
            },
        )
        .finally(() => {
            entry.pending = undefined;
        });
    return entry.pending;
}

/**
 * A section's reference for the host the visitor opened, built from the
 * API's public document and kept for a few minutes. After that the old one
 * keeps being served while a fresh document is fetched, and also when the
 * API cannot be reached.
 */
export async function getReference(
    section: Section,
    host: string | null,
): Promise<Reference> {
    const key = `${section} ${host ?? ''}`;
    let entry = cache.get(key);
    if (!entry) {
        if (cache.size >= MAX_HOSTS) cache.clear();
        entry = { at: 0 };
        cache.set(key, entry);
    }
    if (!entry.value) {
        if (entry.failure && Date.now() - entry.failure.at < RETRY_MS)
            throw entry.failure.error;
        return refresh(section, host, entry);
    }
    if (Date.now() - entry.at > TTL_MS)
        refresh(section, host, entry).catch((err: unknown) =>
            console.error('API reference: refreshing the document failed', err),
        );
    return entry.value;
}
