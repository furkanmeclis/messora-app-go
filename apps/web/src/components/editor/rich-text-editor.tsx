'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { KEYS, NodeApi, type Descendant, type Value } from 'platejs';
import {
    createPlatePlugin,
    ParagraphPlugin,
    Plate,
    PlateContent,
    useEditorRef,
    useEditorSelector,
    usePlateEditor,
    type PlateEditor,
} from 'platejs/react';
import {
    BlockquotePlugin,
    BoldPlugin,
    CodePlugin,
    H1Plugin,
    H2Plugin,
    H3Plugin,
    HorizontalRulePlugin,
    ItalicPlugin,
    StrikethroughPlugin,
} from '@platejs/basic-nodes/react';
import {
    BlockquoteRules,
    BoldRules,
    CodeRules,
    HeadingRules,
    HorizontalRuleRules,
    ItalicRules,
    StrikethroughRules,
} from '@platejs/basic-nodes';
import { IndentPlugin } from '@platejs/indent/react';
import { ListPlugin } from '@platejs/list/react';
import {
    BulletedListRules,
    indentList,
    OrderedListRules,
    outdentList,
    TaskListRules,
} from '@platejs/list';
import { LinkPlugin } from '@platejs/link/react';
import { LinkRules } from '@platejs/link';
import { CodeBlockPlugin, CodeLinePlugin } from '@platejs/code-block/react';
import { CodeBlockRules } from '@platejs/code-block';
import {
    TableCellHeaderPlugin,
    TableCellPlugin,
    TablePlugin,
    TableRowPlugin,
} from '@platejs/table/react';
import { SlashInputPlugin, SlashPlugin } from '@platejs/slash-command/react';
import { MarkdownPlugin } from '@platejs/markdown';
import remarkGfm from 'remark-gfm';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/i18n/client';
import { safeImageSrc } from '@/lib/markdown';
import { createRoom, guardPlugin, type Room } from './guard';
import {
    cleanMarkdown,
    plainMarkdown,
    readPlain,
    sanitizeNodes,
} from './markdown-io';
import {
    BlockList,
    BlockquoteElement,
    BoldLeaf,
    CodeBlockElement,
    CodeLeaf,
    CodeLineElement,
    H1Element,
    H2Element,
    H3Element,
    HrElement,
    ImageElement,
    ItalicLeaf,
    LinkElement,
    ParagraphElement,
    StrikethroughLeaf,
    TableCellElement,
    TableCellHeaderElement,
    TableElement,
    TableRowElement,
} from './nodes';
import { EditorUiContext, SlashInputElement, type EditorUi } from './slash';
import { FloatingToolbar } from './toolbar';
import { pressedKey } from '@/lib/pressed-key';

export type RichTextEditorProps = {
    /** The content as Markdown. */
    value: string;
    /** Called with the new Markdown on every change. */
    onChange: (md: string) => void;
    placeholder?: string;
    /** The id of the editable element. */
    id?: string;
    /** data-testid of the editable element (contenteditable). */
    testId?: string;
    ariaLabel?: string;
    /** The id of an element that labels the editor. */
    ariaLabelledBy?: string;
    minHeight?: number | string;
    /** The longest Markdown allowed; shows a counter and stops typing past it. */
    maxLength?: number;
    disabled?: boolean;
    /** Pasted or dropped files; without it, files are ignored. */
    onPasteFiles?: (files: File[]) => void;
    /** Allow images by https URL (slash menu → Image). */
    allowImages?: boolean;
    variant?: 'default' | 'compact';
    /** The Markdown is read as text (an AI's instructions), not rendered:
     * without the escapes and backslash line breaks a renderer needs. */
    plain?: boolean;
    className?: string;
};

const BLOCKS = [
    KEYS.p,
    KEYS.h1,
    KEYS.h2,
    KEYS.h3,
    KEYS.blockquote,
    KEYS.codeBlock,
];

const EMPTY: Value = [{ type: KEYS.p, children: [{ text: '' }] }];

function plugins(allowImages: boolean, room: Room) {
    const list = [
        ParagraphPlugin.withComponent(ParagraphElement),
        H1Plugin.configure({
            inputRules: [HeadingRules.markdown()],
            rules: { break: { splitReset: true } },
            shortcuts: { toggle: { keys: 'mod+alt+1' } },
        }).withComponent(H1Element),
        H2Plugin.configure({
            inputRules: [HeadingRules.markdown()],
            rules: { break: { splitReset: true } },
            shortcuts: { toggle: { keys: 'mod+alt+2' } },
        }).withComponent(H2Element),
        H3Plugin.configure({
            inputRules: [HeadingRules.markdown()],
            rules: { break: { splitReset: true } },
            shortcuts: { toggle: { keys: 'mod+alt+3' } },
        }).withComponent(H3Element),
        BlockquotePlugin.configure({
            inputRules: [BlockquoteRules.markdown()],
            shortcuts: { toggle: { keys: 'mod+shift+period' } },
        }).withComponent(BlockquoteElement),
        HorizontalRulePlugin.configure({
            inputRules: [HorizontalRuleRules.markdown({ variant: '-' })],
        }).withComponent(HrElement),
        BoldPlugin.configure({
            inputRules: [
                BoldRules.markdown({ variant: '*' }),
                BoldRules.markdown({ variant: '_' }),
            ],
            shortcuts: { toggle: { keys: 'mod+b' } },
        }).withComponent(BoldLeaf),
        ItalicPlugin.configure({
            inputRules: [
                ItalicRules.markdown({ variant: '*' }),
                ItalicRules.markdown({ variant: '_' }),
            ],
            shortcuts: { toggle: { keys: 'mod+i' } },
        }).withComponent(ItalicLeaf),
        StrikethroughPlugin.configure({
            inputRules: [StrikethroughRules.markdown()],
            shortcuts: { toggle: { keys: 'mod+shift+x' } },
        }).withComponent(StrikethroughLeaf),
        CodePlugin.configure({
            inputRules: [CodeRules.markdown()],
            shortcuts: { toggle: { keys: 'mod+e' } },
        }).withComponent(CodeLeaf),
        IndentPlugin.configure({
            inject: { isBlock: true, targetPlugins: BLOCKS },
            options: { offset: 24 },
        }),
        ListPlugin.configure({
            inject: { targetPlugins: BLOCKS },
            render: { belowNodes: BlockList },
            inputRules: [
                BulletedListRules.markdown({ variant: '-' }),
                BulletedListRules.markdown({ variant: '*' }),
                OrderedListRules.markdown({ variant: '.' }),
                OrderedListRules.markdown({ variant: ')' }),
                TaskListRules.markdown({ checked: false }),
                TaskListRules.markdown({ checked: true }),
            ],
        }),
        LinkPlugin.configure({
            options: { allowedSchemes: ['http', 'https', 'mailto'] },
            inputRules: [
                LinkRules.markdown(),
                LinkRules.autolink({ variant: 'space' }),
                LinkRules.autolink({ variant: 'break' }),
                LinkRules.autolink({ variant: 'paste' }),
            ],
        }).withComponent(LinkElement),
        CodeBlockPlugin.configure({
            inputRules: [CodeBlockRules.markdown({ on: 'match' })],
        }).withComponent(CodeBlockElement),
        CodeLinePlugin.withComponent(CodeLineElement),
        TablePlugin.configure({
            options: { disableMerge: true, minColumnWidth: 48 },
        }).withComponent(TableElement),
        TableRowPlugin.withComponent(TableRowElement),
        TableCellPlugin.withComponent(TableCellElement),
        TableCellHeaderPlugin.withComponent(TableCellHeaderElement),
        SlashPlugin.configure({
            options: {
                triggerQuery: (editor) =>
                    !editor.api.some({
                        match: { type: editor.getType(KEYS.codeBlock) },
                    }),
            },
        }),
        SlashInputPlugin.withComponent(SlashInputElement),
        MarkdownPlugin.configure({
            options: {
                remarkPlugins: [remarkGfm],
                remarkStringifyOptions: {
                    bullet: '-',
                    emphasis: '_',
                    rule: '-',
                    fences: true,
                },
            },
        }),
        guardPlugin(room, allowImages),
    ];
    if (allowImages)
        list.push(
            createPlatePlugin({
                key: KEYS.img,
                node: { isElement: true, isVoid: true },
            }).withComponent(ImageElement) as unknown as (typeof list)[number],
        );
    return list;
}

function toNodes(editor: PlateEditor, md: string, allowImages: boolean) {
    if (!md.trim()) return EMPTY;
    try {
        const nodes = sanitizeNodes(
            editor.getApi(MarkdownPlugin).markdown.deserialize(md) as never,
            { allowImages },
        ) as Value;
        return nodes.length ? nodes : EMPTY;
    } catch {
        return md
            .split(/\n{2,}/)
            .map((text) => ({ type: KEYS.p, children: [{ text }] }));
    }
}

/** The editor's content without in-progress inputs (the slash menu). */
function stable(nodes: Descendant[]): Descendant[] {
    return nodes
        .filter((n) => !('type' in n && n.type === KEYS.slashInput))
        .map((n) =>
            'children' in n
                ? ({
                      ...n,
                      children: stable(n.children as Descendant[]),
                  } as Descendant)
                : n,
        );
}

function toMarkdown(editor: PlateEditor): string {
    try {
        return cleanMarkdown(
            editor.getApi(MarkdownPlugin).markdown.serialize({
                value: stable(editor.children),
                preserveEmptyParagraphs: false,
            }),
        );
    } catch {
        return cleanMarkdown(
            editor.children.map((n) => NodeApi.string(n)).join('\n\n'),
        );
    }
}

/**
 * The panel's rich-text editor (Plate). The value in and out is Markdown:
 * it is parsed on mount and whenever `value` changes from outside (a
 * canned response, a reset), and written back on every change. Slash
 * menu, a formatting toolbar over selections and Markdown shortcuts.
 * Load it through `@/components/editor` (lazy), not directly.
 */
export default function RichTextEditor({
    value,
    onChange,
    placeholder,
    id,
    testId,
    ariaLabel,
    ariaLabelledBy,
    minHeight,
    maxLength,
    disabled = false,
    onPasteFiles,
    allowImages = false,
    variant = 'default',
    plain = false,
    className,
}: RichTextEditorProps) {
    const [room] = useState(createRoom);
    const emitted = useRef(value);
    const [length, setLength] = useState(value.length);
    const editor = usePlateEditor(
        {
            plugins: plugins(allowImages, room),
            value: (e) =>
                toNodes(e, plain ? readPlain(value) : value, allowImages),
        },
        [allowImages],
    );

    useEffect(() => {
        room.set(maxLength === undefined ? Infinity : maxLength - length);
    }, [room, maxLength, length]);

    // A change from outside (a canned response, cleared after sending).
    useEffect(() => {
        if (value === emitted.current) return;
        emitted.current = value;
        editor.tf.setValue(
            toNodes(editor, plain ? readPlain(value) : value, allowImages),
        );
        setLength(value.length);
    }, [value, editor, allowImages, plain]);

    return (
        <Plate
            editor={editor}
            readOnly={disabled}
            onValueChange={({ editor: e }) => {
                const md = plain ? plainMarkdown(toMarkdown(e)) : toMarkdown(e);
                if (md === emitted.current) return;
                emitted.current = md;
                setLength(md.length);
                onChange(md);
            }}
        >
            <Surface
                id={id}
                testId={testId}
                ariaLabel={ariaLabel}
                ariaLabelledBy={ariaLabelledBy}
                placeholder={placeholder}
                minHeight={minHeight}
                maxLength={maxLength}
                length={length}
                disabled={disabled}
                onPasteFiles={onPasteFiles}
                allowImages={allowImages}
                variant={variant}
                className={className}
            />
        </Plate>
    );
}

function Surface({
    id,
    testId,
    ariaLabel,
    ariaLabelledBy,
    placeholder,
    minHeight,
    maxLength,
    length,
    disabled,
    onPasteFiles,
    allowImages,
    variant,
    className,
}: Omit<RichTextEditorProps, 'value' | 'onChange' | 'plain'> & {
    length: number;
    disabled: boolean;
    allowImages: boolean;
    variant: 'default' | 'compact';
}) {
    const t = useT();
    const editor = useEditorRef();
    const container = useRef<HTMLDivElement>(null);
    const hintId = useId();
    const [focusWithin, setFocusWithin] = useState(false);
    const [forced, setForced] = useState(false);
    const [linkMode, setLinkMode] = useState(false);
    const [imageOpen, setImageOpen] = useState(false);
    const expanded = useEditorSelector((e) => e.api.isExpanded(), []);
    const inCode = useEditorSelector(
        (e) => e.api.some({ match: { type: KEYS.codeBlock } }),
        [],
    );
    const over = maxLength !== undefined && length > maxLength;
    const compact = variant === 'compact';

    const ui = useMemo<EditorUi>(
        () => ({ allowImages, requestImage: () => setImageOpen(true) }),
        [allowImages],
    );

    const toolbar =
        !disabled &&
        (forced || linkMode || (expanded && focusWithin && !inCode));

    const focusToolbar = () =>
        requestAnimationFrame(() =>
            container.current
                ?.querySelector<HTMLElement>(
                    '[data-editor-toolbar] [data-toolbar-item]',
                )
                ?.focus(),
        );

    const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        const mod = e.metaKey || e.ctrlKey;
        if (e.altKey && e.key === 'F10') {
            e.preventDefault();
            setForced(true);
            focusToolbar();
        } else if (mod && !e.shiftKey && pressedKey(e) === 'k') {
            e.preventDefault();
            if (expanded || editor.api.some({ match: { type: KEYS.link } })) {
                setLinkMode(true);
                setForced(true);
            }
        } else if (
            e.key === 'Tab' &&
            !mod &&
            !e.altKey &&
            !e.defaultPrevented
        ) {
            const block = editor.api.block();
            if (
                block &&
                (block[0] as { listStyleType?: string }).listStyleType
            ) {
                e.preventDefault();
                if (e.shiftKey) outdentList(editor);
                else indentList(editor);
            }
        } else if (e.key === 'Escape' && (forced || linkMode)) {
            e.preventDefault();
            setForced(false);
            setLinkMode(false);
        }
    };

    // Tab must be able to leave the editor. It indents only inside a list or
    // code; there, Escape first lets the next Tab leave too.
    const leaving = useRef(false);
    const onKeyDownCapture = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Escape') {
            leaving.current = true;
            return;
        }
        if (e.key === 'Tab') {
            const block = editor.api.block()?.[0] as
                { listStyleType?: string } | undefined;
            const indents = Boolean(block?.listStyleType) || inCode;
            if (leaving.current || !indents) e.stopPropagation();
        }
        if (e.key !== 'Shift') leaving.current = false;
    };

    const files = (list: FileList | null | undefined) =>
        list ? Array.from(list) : [];

    return (
        <EditorUiContext.Provider value={ui}>
            <div className={cn('grid gap-1', className)}>
                <div
                    ref={container}
                    onFocus={() => setFocusWithin(true)}
                    onBlur={(e) => {
                        if (container.current?.contains(e.relatedTarget))
                            return;
                        setFocusWithin(false);
                        setForced(false);
                        setLinkMode(false);
                    }}
                    className={cn(
                        'relative w-full rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30',
                        over &&
                            'border-destructive ring-3 ring-destructive/20 dark:border-destructive/50',
                        disabled &&
                            'cursor-not-allowed bg-input/50 opacity-50 dark:bg-input/80',
                    )}
                >
                    <PlateContent
                        onKeyDownCapture={onKeyDownCapture}
                        id={id}
                        data-testid={testId}
                        aria-label={ariaLabel}
                        aria-labelledby={ariaLabelledBy}
                        aria-describedby={hintId}
                        aria-invalid={over || undefined}
                        placeholder={placeholder ?? t('editor.placeholder')}
                        onKeyDown={onKeyDown}
                        onPaste={(e) => {
                            const list = files(e.clipboardData?.files);
                            const text = e.clipboardData?.getData('text/plain');
                            if (list.length && !text) {
                                e.preventDefault();
                                onPasteFiles?.(list);
                            }
                        }}
                        onDrop={(e) => {
                            const list = files(e.dataTransfer?.files);
                            if (list.length) {
                                e.preventDefault();
                                onPasteFiles?.(list);
                            }
                        }}
                        style={{
                            minHeight: minHeight ?? (compact ? 72 : 144),
                        }}
                        className={cn(
                            'w-full rounded-lg px-2.5 py-2 text-base break-words outline-none md:text-sm [&_[data-slate-placeholder]]:text-muted-foreground [&_[data-slate-placeholder]]:!opacity-100',
                            compact && 'py-1.5',
                        )}
                    />
                    <FloatingToolbar
                        container={container}
                        visible={toolbar}
                        linkMode={linkMode}
                        onLinkMode={(on) => {
                            setLinkMode(on);
                            if (!on) setForced(false);
                        }}
                        onClose={() => {
                            setForced(false);
                            setLinkMode(false);
                        }}
                    />
                </div>
                <div
                    id={hintId}
                    className="flex items-start justify-between gap-2 text-xs text-muted-foreground"
                >
                    <span className={cn(compact && 'sr-only')}>
                        {t('editor.hint')}{' '}
                        <span className="sr-only">
                            {t('editor.toolbar.focusHint')}
                        </span>
                    </span>
                    {maxLength !== undefined && (
                        <span
                            className={cn(
                                'shrink-0 tabular-nums',
                                over && 'font-medium text-destructive',
                            )}
                        >
                            {t('editor.counter', {
                                count: length,
                                max: maxLength,
                            })}
                            {over && (
                                <span className="sr-only">
                                    {' '}
                                    {t('editor.tooLong', { max: maxLength })}
                                </span>
                            )}
                        </span>
                    )}
                </div>
            </div>
            {allowImages && (
                <ImageDialog
                    open={imageOpen}
                    onOpenChange={setImageOpen}
                    onInsert={(url, alt) => {
                        setImageOpen(false);
                        editor.tf.insertNodes(
                            {
                                type: KEYS.img,
                                url,
                                caption: [{ text: alt }],
                                children: [{ text: '' }],
                            },
                            { select: true },
                        );
                        editor.tf.focus();
                    }}
                />
            )}
        </EditorUiContext.Provider>
    );
}

function ImageDialog({
    open,
    onOpenChange,
    onInsert,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onInsert: (url: string, alt: string) => void;
}) {
    const t = useT();
    const [url, setUrl] = useState('');
    const [alt, setAlt] = useState('');
    const [error, setError] = useState(false);
    const urlId = useId();
    const altId = useId();
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const src = safeImageSrc(url);
        if (!src) {
            setError(true);
            return;
        }
        onInsert(src, alt.trim());
        setUrl('');
        setAlt('');
    };
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>{t('editor.image.title')}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label htmlFor={urlId}>{t('editor.image.url')}</Label>
                        <Input
                            id={urlId}
                            value={url}
                            inputMode="url"
                            placeholder={t('editor.image.placeholder')}
                            aria-invalid={error || undefined}
                            onChange={(e) => {
                                setUrl(e.target.value);
                                setError(false);
                            }}
                        />
                        {error && (
                            <p
                                role="alert"
                                className="text-xs text-destructive"
                            >
                                {t('editor.image.invalid')}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor={altId}>{t('editor.image.alt')}</Label>
                        <Input
                            id={altId}
                            value={alt}
                            maxLength={200}
                            placeholder={t('editor.image.altPlaceholder')}
                            onChange={(e) => setAlt(e.target.value)}
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            {t('editor.image.cancel')}
                        </Button>
                        <Button type="submit">
                            {t('editor.image.insert')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
