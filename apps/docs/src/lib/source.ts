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
 * The introduction page: the document's info.description (rendered by the
 * API from apps/backend/internal/platform/apidocs/intro.md). Its first
 * paragraph becomes the page description, the rest the body.
 */
function intro(doc: OpenAPIDocument): IntroData {
    const md = (doc.info?.description ?? '').trim();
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

/** The navigation group of the partner operations (apidocs.TagGroups). */
const PARTNER_GROUP = 'Partner API';

/** A guide page, rendered and searched like the introduction. */
function guide(g: Guide): IntroData {
    return {
        title: g.title,
        description: g.description,
        body: g.body,
        toc: getTableOfContents(g.body),
        structuredData: structure(g.body),
    };
}

async function build(doc: OpenAPIDocument) {
    const openapi = createOpenAPI({
        input: { messora: () => doc as never },
    });
    const generated = await openapi.staticSource({
        groupBy: 'tag',
        per: 'operation',
        meta: { folderStyle: 'folder' },
        slugify,
        name(output) {
            const id =
                output.type === 'operation'
                    ? this.fromExtractedOperation(output.item)?.operation
                          .operationId
                    : undefined;
            return id ? kebab(id) : slugify(output.info.title);
        },
    });
    // The navigation follows the document's own tag groups (x-tagGroups):
    // each group is a heading with its tags as folders below it, the
    // introduction first.
    const groups = doc['x-tagGroups'] ?? [];
    for (const file of generated.files) {
        if (file.type !== 'meta') continue;
        const data = file.data as { pages?: string[] };
        if (file.path === 'meta.json') {
            data.pages = groups.length
                ? [
                      'index',
                      ...groups.flatMap((g) => [
                          `---${g.name}---`,
                          `...${slugify(g.name)}`,
                      ]),
                  ]
                : ['index', ...(data.pages ?? [])];
            continue;
        }
        const group = groups.find(
            (g) => file.path === `${slugify(g.name)}/meta.json`,
        );
        if (!group) continue;
        data.pages = group.tags.map(slugify);
        // The Partner API group starts with its guides, then the reference.
        if (group.name === PARTNER_GROUP)
            data.pages = [
                '---Guides---',
                ...partnerGuides.map((g) => g.slug),
                '---Reference---',
                ...data.pages,
            ];
    }
    const introPage = intro(doc);
    const pages: { type: 'page'; path: string; data: IntroData }[] = [
        { type: 'page', path: 'index.json', data: introPage },
    ];
    // The guides only where the document has the Partner API group.
    if (groups.some((g) => g.name === PARTNER_GROUP))
        for (const g of partnerGuides)
            pages.push({
                type: 'page',
                path: `${slugify(PARTNER_GROUP)}/${g.slug}.json`,
                data: guide(g),
            });
    const introSource: Source<{
        pageData: PageData & IntroData;
        metaData: MetaData;
    }> = { files: pages };
    const source = loader(
        {
            intro: introSource,
            openapi: generated,
        },
        {
            baseUrl: '/',
            plugins: [openapi.loaderPlugin(), plainDescriptions],
        },
    );
    const search = createFromSource(source);
    return { source, search };
}

export type Reference = Awaited<ReturnType<typeof build>>;

/** How long a host's reference is served before the document is fetched again. */
const TTL_MS = 5 * 60_000;
/** Hosts kept at once (the shared host, workspace addresses). */
const MAX_HOSTS = 500;

/** A failed first fetch is not retried for this long (the API is down). */
const RETRY_MS = 10_000;

type Entry = {
    at: number;
    value?: Reference;
    pending?: Promise<Reference>;
    failure?: { at: number; error: unknown };
};
const cache = new Map<string, Entry>();

function refresh(host: string | null, entry: Entry) {
    entry.pending ??= fetchSpec(host)
        .then(build)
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
 * The reference for the host the visitor opened, built from the API's
 * public document and kept for a few minutes. After that the old one keeps
 * being served while a fresh document is fetched, and also when the API
 * cannot be reached.
 */
export async function getReference(host: string | null): Promise<Reference> {
    const key = host ?? '';
    let entry = cache.get(key);
    if (!entry) {
        if (cache.size >= MAX_HOSTS) cache.clear();
        entry = { at: 0 };
        cache.set(key, entry);
    }
    if (!entry.value) {
        if (entry.failure && Date.now() - entry.failure.at < RETRY_MS)
            throw entry.failure.error;
        return refresh(host, entry);
    }
    if (Date.now() - entry.at > TTL_MS)
        refresh(host, entry).catch((err: unknown) =>
            console.error('API reference: refreshing the document failed', err),
        );
    return entry.value;
}
