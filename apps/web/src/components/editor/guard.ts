/**
 * Guard rails of the rich-text editor, as a headless (Slate) plugin so the
 * unit tests run it under node --test.
 */

import { createSlatePlugin, ElementApi, KEYS, NodeApi, TextApi } from 'platejs';
import { MarkdownPlugin } from '@platejs/markdown';
import { safeHref, safeImageSrc } from '../../lib/markdown.ts';

/** How many more characters fit (Infinity without maxLength). */
export type Room = { get: () => number; set: (n: number) => void };

export const createRoom = (): Room => {
    let n = Infinity;
    return { get: () => n, set: (v) => (n = v) };
};

/**
 * The editor's guard rails: stops typing past maxLength, reads multi-line
 * text typed in one go (dictation, test tools) as Markdown like a paste,
 * and keeps the content safe whatever its source (paste, Markdown, HTML):
 * links only http(s)/mailto, images only https and only when allowed, no
 * raw HTML.
 */
export const guardPlugin = (room: Room, allowImages: boolean) =>
    createSlatePlugin({ key: 'messoraGuard' }).overrideEditor(
        ({
            editor,
            tf: { insertBreak, insertFragment, insertText, normalizeNode },
        }) => ({
            transforms: {
                insertText(text, options) {
                    if (text.length > room.get()) return;
                    if (
                        text.length > 1 &&
                        text.includes('\n') &&
                        !editor.api.some({ match: { type: KEYS.codeBlock } })
                    ) {
                        const nodes = editor
                            .getApi(MarkdownPlugin)
                            .markdown.deserialize(text);
                        editor.tf.insertFragment(nodes);
                        return;
                    }
                    insertText(text, options);
                },
                insertBreak() {
                    if (room.get() < 1) return;
                    insertBreak();
                },
                insertFragment(fragment, options) {
                    const len = fragment
                        .map((n) => NodeApi.string(n))
                        .join('\n').length;
                    if (len > room.get()) return;
                    insertFragment(fragment, options);
                },
                normalizeNode(entry, options) {
                    const [node, path] = entry;
                    if (TextApi.isText(node) && node.rawHtml) {
                        editor.tf.unsetNodes('rawHtml', { at: path });
                        return;
                    }
                    if (ElementApi.isElement(node) && node.type === KEYS.link) {
                        if (!safeHref(String(node.url ?? ''))) {
                            editor.tf.unwrapNodes({ at: path });
                            return;
                        }
                    }
                    if (
                        ElementApi.isElement(node) &&
                        node.type === KEYS.img &&
                        (!allowImages || !safeImageSrc(String(node.url ?? '')))
                    ) {
                        const url = String(node.url ?? '');
                        const caption = node.caption as
                            { text?: string }[] | undefined;
                        const alt =
                            caption?.map((c) => c.text ?? '').join('') ?? '';
                        const href = safeHref(url);
                        editor.tf.withoutNormalizing(() => {
                            editor.tf.removeNodes({ at: path });
                            editor.tf.insertNodes(
                                {
                                    type: KEYS.p,
                                    children: href
                                        ? [
                                              { text: '' },
                                              {
                                                  type: KEYS.link,
                                                  url: href,
                                                  children: [
                                                      { text: alt || href },
                                                  ],
                                              },
                                              { text: '' },
                                          ]
                                        : [{ text: alt }],
                                },
                                { at: path },
                            );
                        });
                        return;
                    }
                    normalizeNode(entry, options);
                },
            },
        }),
    );
