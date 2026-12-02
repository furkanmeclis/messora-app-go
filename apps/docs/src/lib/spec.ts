import http from 'node:http';
import https from 'node:https';

/** The Go API inside the Compose network (never the public address). */
const API = (
    process.env.MESSORA_API_INTERNAL_URL ?? 'http://messora-api:8080'
).replace(/\/+$/, '');

/** Documents larger than this are refused (the real one is ~0.5 MB). */
const MAX_BYTES = 16 << 20;
const TIMEOUT_MS = 10_000;

export type OpenAPIDocument = {
    info?: { title?: string; version?: string; description?: string };
    servers?: { url: string; description?: string }[];
    tags?: { name: string; 'x-displayName'?: string }[];
    'x-tagGroups'?: { name: string; tags: string[] }[];
    [key: string]: unknown;
};

/**
 * Fetches a public OpenAPI document (apps/backend/internal/platform/apidocs:
 * `path` is the main one or the Partner API's) as the API serves it at
 * `host`: a
 * Kurumsal workspace's own address gets the document with its own API
 * address and introduction, every other host the generic one. The API
 * reads the address from the Host header (Caddy passes it through), which
 * fetch() cannot set, hence node:http.
 */
export function fetchSpec(
    host: string | null,
    path: string,
): Promise<OpenAPIDocument> {
    const url = new URL(API + path);
    const client = url.protocol === 'https:' ? https : http;
    return new Promise((resolve, reject) => {
        const req = client.get(
            url,
            {
                headers: {
                    accept: 'application/json',
                    ...(host ? { host } : {}),
                },
                timeout: TIMEOUT_MS,
            },
            (res) => {
                if (res.statusCode !== 200) {
                    res.resume();
                    reject(
                        new Error(`${path} answered ${res.statusCode}`),
                    );
                    return;
                }
                const chunks: Buffer[] = [];
                let size = 0;
                res.on('data', (c: Buffer) => {
                    size += c.length;
                    if (size > MAX_BYTES) {
                        req.destroy(new Error(`${path} is too large`));
                        return;
                    }
                    chunks.push(c);
                });
                res.on('end', () => {
                    try {
                        const doc = JSON.parse(
                            Buffer.concat(chunks).toString('utf8'),
                        ) as OpenAPIDocument;
                        if (!doc || typeof doc !== 'object' || !doc.paths)
                            throw new Error(`${path} is not a document`);
                        resolve(doc);
                    } catch (e) {
                        reject(e);
                    }
                });
                res.on('error', reject);
            },
        );
        req.on('timeout', () =>
            req.destroy(new Error(`${path} timed out`)),
        );
        req.on('error', reject);
    });
}
