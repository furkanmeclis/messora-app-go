'use client';
import { createOpenAPIPage } from 'fumadocs-openapi/ui';

/** Shown in the code samples instead of the reader's key. */
const KEY_PLACEHOLDER = 'msk_live_YOUR_KEY';

/** Fumadocs masks entered secrets in samples as asterisks. */
const MASKED = /^\*+$/;

export const OpenAPIPage = createOpenAPIPage({
    playground: {
        // The bearer key: the samples always show the placeholder (never a
        // key the reader typed into the playground); requests send the key.
        authProviders: [
            {
                on: 'apiKey',
                onRequest(data, value) {
                    const key =
                        typeof value === 'string' &&
                        value !== '' &&
                        !MASKED.test(value)
                            ? value
                            : KEY_PLACEHOLDER;
                    data.header.Authorization = `Bearer ${key}`;
                },
            },
        ],
    },
});
