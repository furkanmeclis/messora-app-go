'use client';

import {
    createContext,
    useContext,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { PlateEditor } from 'platejs/react';
import { PlateElement, type PlateElementProps } from 'platejs/react';
import {
    useComboboxInput,
    useHTMLInputCursorState,
} from '@platejs/combobox/react';
import { insertEmptyCodeBlock } from '@platejs/code-block';
import { toggleList } from '@platejs/list';
import { BlockquotePlugin } from '@platejs/basic-nodes/react';
import { TablePlugin } from '@platejs/table/react';
import {
    Code2,
    Heading1,
    Heading2,
    Heading3,
    ImageIcon,
    List,
    ListChecks,
    ListOrdered,
    Minus,
    Quote,
    Table,
    type LucideIcon,
} from 'lucide-react';
import { cn } from 'cn';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';

/** What the editor's UI pieces need from the host component. */
export type EditorUi = {
    allowImages: boolean;
    requestImage: () => void;
};

export const EditorUiContext = createContext<EditorUi>({
    allowImages: false,
    requestImage: () => {},
});

type Command = {
    key: string;
    label: MessageKey;
    icon: LucideIcon;
    /** Extra search words (both languages). */
    words: string;
    run: (editor: PlateEditor, ui: EditorUi) => void;
};

const insertBlockAfter = (editor: PlateEditor, node: object) => {
    const block = editor.api.block();
    const empty = block && editor.api.isEmpty(block[0]);
    editor.tf.withoutNormalizing(() => {
        if (block && empty) editor.tf.removeNodes({ at: block[1] });
        editor.tf.insertNodes(node as never, { select: true });
    });
};

const COMMANDS: Command[] = [
    {
        key: 'h1',
        label: 'editor.blocks.h1',
        icon: Heading1,
        words: 'heading title başlık h1',
        run: (e) => e.tf.toggleBlock('h1'),
    },
    {
        key: 'h2',
        label: 'editor.blocks.h2',
        icon: Heading2,
        words: 'heading subtitle başlık h2',
        run: (e) => e.tf.toggleBlock('h2'),
    },
    {
        key: 'h3',
        label: 'editor.blocks.h3',
        icon: Heading3,
        words: 'heading başlık h3',
        run: (e) => e.tf.toggleBlock('h3'),
    },
    {
        key: 'ul',
        label: 'editor.blocks.ul',
        icon: List,
        words: 'bullet list unordered liste madde',
        run: (e) => toggleList(e, { listStyleType: 'disc' }),
    },
    {
        key: 'ol',
        label: 'editor.blocks.ol',
        icon: ListOrdered,
        words: 'numbered ordered list liste numaralı sıralı',
        run: (e) => toggleList(e, { listStyleType: 'decimal' }),
    },
    {
        key: 'todo',
        label: 'editor.blocks.todo',
        icon: ListChecks,
        words: 'todo task checklist check yapılacak görev onay',
        run: (e) => toggleList(e, { listStyleType: 'todo' }),
    },
    {
        key: 'quote',
        label: 'editor.blocks.quote',
        icon: Quote,
        words: 'quote blockquote alıntı',
        run: (e) => e.getTransforms(BlockquotePlugin).blockquote.toggle(),
    },
    {
        key: 'code',
        label: 'editor.blocks.code',
        icon: Code2,
        words: 'code block snippet kod',
        run: (e) =>
            insertEmptyCodeBlock(e, { insertNodesOptions: { select: true } }),
    },
    {
        key: 'table',
        label: 'editor.blocks.table',
        icon: Table,
        words: 'table grid tablo',
        run: (e) =>
            e
                .getTransforms(TablePlugin)
                .insert.table({ colCount: 2, rowCount: 3 }, { select: true }),
    },
    {
        key: 'hr',
        label: 'editor.blocks.hr',
        icon: Minus,
        words: 'divider rule line separator hr ayırıcı çizgi',
        run: (e) => {
            insertBlockAfter(e, { type: 'hr', children: [{ text: '' }] });
            e.tf.insertNodes(
                { type: 'p', children: [{ text: '' }] },
                { select: true },
            );
        },
    },
    {
        key: 'image',
        label: 'editor.blocks.image',
        icon: ImageIcon,
        words: 'image picture logo görsel resim',
        run: (_e, ui) => ui.requestImage(),
    },
];

const fold = (s: string) =>
    s
        .toLocaleLowerCase('tr')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/ı/g, 'i');

/**
 * The slash menu: typing "/" puts this inline input in the text; it lists
 * the blocks to insert, filtered by what follows the slash. Arrow keys
 * move, Enter inserts, Escape (or leaving) puts the typed text back.
 */
export function SlashInputElement(props: PlateElementProps) {
    const { editor } = props;
    const t = useT();
    const ui = useContext(EditorUiContext);
    const inputRef = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const listId = useId();
    const cursorState = useHTMLInputCursorState(inputRef);

    const items = useMemo(() => {
        const q = fold(query.trim());
        return COMMANDS.filter(
            (c) =>
                (c.key !== 'image' || ui.allowImages) &&
                (!q || fold(`${t(c.label)} ${c.words}`).includes(q)),
        );
    }, [query, t, ui.allowImages]);

    const { props: inputProps, removeInput } = useComboboxInput({
        ref: inputRef,
        cursorState,
        cancelInputOnBlur: true,
        onCancelInput: (cause) => {
            if (cause !== 'backspace') editor.tf.insertText(`/${query}`);
            if (cause === 'arrowLeft' || cause === 'arrowRight')
                editor.tf.move({
                    distance: 1,
                    reverse: cause === 'arrowLeft',
                });
        },
    });

    const run = (c: Command) => {
        removeInput(true);
        c.run(editor, ui);
    };

    const current = Math.min(active, Math.max(0, items.length - 1));
    const optionId = (i: number) => `${listId}-${i}`;

    return (
        <PlateElement {...props} as="span" className="inline-block">
            <span contentEditable={false} className="text-primary">
                /
                <input
                    ref={inputRef}
                    value={query}
                    size={Math.max(1, query.length)}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setActive(0);
                    }}
                    onBlur={inputProps.onBlur}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            if (!items.length) return;
                            const d = e.key === 'ArrowDown' ? 1 : -1;
                            setActive(
                                (current + d + items.length) % items.length,
                            );
                            return;
                        }
                        if (e.key === 'Enter' || e.key === 'Tab') {
                            e.preventDefault();
                            const c = items[current];
                            if (c) run(c);
                            else {
                                removeInput(true);
                                editor.tf.insertText(`/${query}`);
                            }
                            return;
                        }
                        if (e.key === ' ' && !items.length) {
                            e.preventDefault();
                            removeInput(true);
                            editor.tf.insertText(`/${query} `);
                            return;
                        }
                        inputProps.onKeyDown(e);
                    }}
                    role="combobox"
                    aria-label={t('editor.slash.label')}
                    aria-expanded
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-activedescendant={
                        items.length ? optionId(current) : undefined
                    }
                    className="w-auto min-w-px border-0 bg-transparent p-0 text-foreground outline-none"
                />
            </span>
            <SlashList
                anchor={inputRef}
                id={listId}
                label={t('editor.slash.label')}
            >
                {items.length === 0 ? (
                    <li className="px-2 py-1.5 text-sm text-muted-foreground">
                        {t('editor.slash.empty')}
                    </li>
                ) : (
                    items.map((c, i) => (
                        <li
                            key={c.key}
                            id={optionId(i)}
                            role="option"
                            aria-selected={i === current}
                            onMouseDown={(e) => {
                                e.preventDefault();
                                run(c);
                            }}
                            onMouseEnter={() => setActive(i)}
                            className={cn(
                                'flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm',
                                i === current &&
                                    'bg-accent text-accent-foreground',
                            )}
                        >
                            <c.icon className="size-4 text-muted-foreground" />
                            {t(c.label)}
                        </li>
                    ))
                )}
            </SlashList>
            {props.children}
        </PlateElement>
    );
}

/** The command list, in a portal next to the slash input. */
function SlashList({
    anchor,
    id,
    label,
    children,
}: {
    anchor: React.RefObject<HTMLInputElement | null>;
    id: string;
    label: string;
    children: React.ReactNode;
}) {
    const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
    const listRef = useRef<HTMLUListElement>(null);
    useLayoutEffect(() => {
        const place = () => {
            const r = anchor.current?.getBoundingClientRect();
            if (!r) return;
            const h = listRef.current?.offsetHeight ?? 280;
            const below = r.bottom + 6;
            const top =
                below + h > window.innerHeight && r.top - h - 6 > 0
                    ? r.top - h - 6
                    : below;
            const left = Math.min(
                Math.max(8, r.left - 8),
                window.innerWidth - 240,
            );
            setPos({ left, top });
        };
        place();
        window.addEventListener('scroll', place, true);
        window.addEventListener('resize', place);
        return () => {
            window.removeEventListener('scroll', place, true);
            window.removeEventListener('resize', place);
        };
    }, [anchor]);
    // Keep the active option in view.
    useEffect(() => {
        listRef.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    });
    if (typeof document === 'undefined') return null;
    return createPortal(
        <ul
            ref={listRef}
            id={id}
            role="listbox"
            aria-label={label}
            contentEditable={false}
            style={pos ?? { visibility: 'hidden' }}
            className="fixed z-50 max-h-72 w-56 overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg shadow-black/5"
        >
            {children}
        </ul>,
        document.body,
    );
}
