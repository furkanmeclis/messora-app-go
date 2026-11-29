'use client';

import type { TImageElement, TLinkElement, TListElement } from 'platejs';
import { isOrderedList } from '@platejs/list';
import { TablePlugin } from '@platejs/table/react';
import {
    useTodoListElement,
    useTodoListElementState,
} from '@platejs/list/react';
import {
    PlateElement,
    PlateLeaf,
    useEditorRef,
    useFocused,
    useReadOnly,
    useSelected,
    type PlateElementProps,
    type PlateLeafProps,
    type RenderNodeWrapper,
} from 'platejs/react';
import {
    Columns3,
    Rows3,
    Trash2,
    TableColumnsSplit,
    TableRowsSplit,
    X,
} from 'lucide-react';
import { cn } from 'cn';
import { Checkbox } from '@/components/ui/checkbox';
import { useT } from '@/i18n/client';
import { safeHref, safeImageSrc } from '@/lib/markdown';

// ── Blocks ─────────────────────────────────────────────────────────────────

export function ParagraphElement(props: PlateElementProps) {
    return <PlateElement {...props} className="m-0 py-0.5" />;
}

export function H1Element(props: PlateElementProps) {
    return (
        <PlateElement
            {...props}
            as="h1"
            className="mt-3 mb-1 text-xl font-semibold first:mt-0"
        />
    );
}

export function H2Element(props: PlateElementProps) {
    return (
        <PlateElement
            {...props}
            as="h2"
            className="mt-3 mb-1 text-lg font-semibold first:mt-0"
        />
    );
}

export function H3Element(props: PlateElementProps) {
    return (
        <PlateElement
            {...props}
            as="h3"
            className="mt-2 mb-1 text-base font-semibold first:mt-0"
        />
    );
}

export function BlockquoteElement(props: PlateElementProps) {
    return (
        <PlateElement
            {...props}
            as="blockquote"
            className="my-1 border-l-2 pl-3 text-muted-foreground"
        />
    );
}

export function HrElement(props: PlateElementProps) {
    const selected = useSelected();
    const focused = useFocused();
    return (
        <PlateElement {...props} className="py-2">
            <div contentEditable={false}>
                <hr
                    className={cn(
                        'h-0.5 rounded-sm border-none bg-border bg-clip-content',
                        selected && focused && 'ring-2 ring-ring ring-offset-2',
                    )}
                />
            </div>
            {props.children}
        </PlateElement>
    );
}

export function CodeBlockElement(props: PlateElementProps) {
    return (
        <PlateElement
            {...props}
            className="my-1 rounded-lg bg-muted p-3 font-mono text-xs"
        >
            <pre className="overflow-x-auto">
                <code>{props.children}</code>
            </pre>
        </PlateElement>
    );
}

export function CodeLineElement(props: PlateElementProps) {
    return <PlateElement {...props} className="whitespace-pre-wrap" />;
}

export function LinkElement(props: PlateElementProps<TLinkElement>) {
    const href = safeHref(props.element.url ?? '') ?? undefined;
    return (
        <PlateElement
            {...props}
            as="a"
            className="font-medium text-primary underline underline-offset-2"
            attributes={{
                ...props.attributes,
                href,
                target: '_blank',
                rel: 'noopener noreferrer nofollow',
            }}
        >
            {props.children}
        </PlateElement>
    );
}

export function ImageElement(props: PlateElementProps<TImageElement>) {
    const t = useT();
    const editor = useEditorRef();
    const selected = useSelected();
    const focused = useFocused();
    const readOnly = useReadOnly();
    const src = safeImageSrc(props.element.url ?? '');
    const caption = props.element.caption as { text?: string }[] | undefined;
    const alt = caption?.map((c) => c.text ?? '').join('') ?? '';
    return (
        <PlateElement {...props} className="py-1">
            <div contentEditable={false} className="relative inline-block">
                {src ? (
                    // An https image the author linked (allowImages only).
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={src}
                        alt={alt}
                        referrerPolicy="no-referrer"
                        className={cn(
                            'max-h-40 max-w-full rounded',
                            selected &&
                                focused &&
                                'ring-2 ring-ring ring-offset-2',
                        )}
                    />
                ) : null}
                {selected && !readOnly && (
                    <button
                        type="button"
                        aria-label={t('editor.image.remove')}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                            editor.tf.removeNodes({
                                at: editor.api.findPath(props.element),
                            })
                        }
                        className="absolute top-1 right-1 rounded-md bg-background/90 p-1 text-muted-foreground shadow hover:text-foreground"
                    >
                        <X className="size-3.5" />
                    </button>
                )}
            </div>
            {props.children}
        </PlateElement>
    );
}

// ── Lists (indent lists: each item is a block with listStyleType) ─────────

/** Wraps a block with listStyleType in ul/ol so it shows its marker. */
export const BlockList: RenderNodeWrapper = (props) => {
    if (!props.element.listStyleType) return;
    return function ListWrapper(p) {
        return <List {...p} />;
    };
};

function List(props: PlateElementProps) {
    const { listStart, listStyleType } = props.element as TListElement;
    const Tag = isOrderedList(props.element) ? 'ol' : 'ul';
    const todo = listStyleType === 'todo';
    return (
        <Tag
            className="relative m-0 p-0"
            style={{ listStyleType: todo ? 'none' : listStyleType }}
            start={listStart}
        >
            {todo && <TodoMarker {...props} />}
            <li
                className={cn(
                    todo && 'list-none',
                    todo &&
                        !!props.element.checked &&
                        'text-muted-foreground line-through',
                )}
            >
                {props.children}
            </li>
        </Tag>
    );
}

function TodoMarker(props: PlateElementProps) {
    const t = useT();
    const state = useTodoListElementState({ element: props.element });
    const { checkboxProps } = useTodoListElement(state);
    const readOnly = useReadOnly();
    return (
        <div contentEditable={false}>
            <Checkbox
                aria-label={t('editor.todo.toggle')}
                className={cn(
                    'absolute top-1.5 -left-6',
                    readOnly && 'pointer-events-none',
                )}
                {...checkboxProps}
            />
        </div>
    );
}

// ── Tables ─────────────────────────────────────────────────────────────────

export function TableElement(props: PlateElementProps) {
    const t = useT();
    const editor = useEditorRef();
    const selected = useSelected();
    const readOnly = useReadOnly();
    const tf = editor.getTransforms(TablePlugin);
    const tools: [string, typeof Rows3, () => void][] = [
        [t('editor.table.addRow'), Rows3, () => tf.insert.tableRow()],
        [t('editor.table.addColumn'), Columns3, () => tf.insert.tableColumn()],
        [
            t('editor.table.deleteRow'),
            TableRowsSplit,
            () => tf.remove.tableRow(),
        ],
        [
            t('editor.table.deleteColumn'),
            TableColumnsSplit,
            () => tf.remove.tableColumn(),
        ],
        [t('editor.table.deleteTable'), Trash2, () => tf.remove.table()],
    ];
    return (
        <PlateElement {...props} className="my-2">
            {selected && !readOnly && (
                <div
                    contentEditable={false}
                    role="toolbar"
                    aria-label={t('editor.table.label')}
                    className="mb-1 flex flex-wrap gap-0.5"
                >
                    {tools.map(([label, Icon, run]) => (
                        <button
                            key={label}
                            type="button"
                            title={label}
                            aria-label={label}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                                run();
                                editor.tf.focus();
                            }}
                            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                            <Icon className="size-3.5" />
                        </button>
                    ))}
                </div>
            )}
            <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                    <tbody>{props.children}</tbody>
                </table>
            </div>
        </PlateElement>
    );
}

export function TableRowElement(props: PlateElementProps) {
    return <PlateElement {...props} as="tr" />;
}

export function TableCellElement(props: PlateElementProps) {
    return (
        <PlateElement
            {...props}
            as="td"
            className="min-w-16 border px-2 py-1 align-top"
        />
    );
}

export function TableCellHeaderElement(props: PlateElementProps) {
    return (
        <PlateElement
            {...props}
            as="th"
            className="min-w-16 border bg-muted/50 px-2 py-1 text-left align-top font-semibold"
        />
    );
}

// ── Marks ──────────────────────────────────────────────────────────────────

export function BoldLeaf(props: PlateLeafProps) {
    return <PlateLeaf {...props} as="strong" className="font-semibold" />;
}

export function ItalicLeaf(props: PlateLeafProps) {
    return <PlateLeaf {...props} as="em" />;
}

export function StrikethroughLeaf(props: PlateLeafProps) {
    return <PlateLeaf {...props} as="s" />;
}

export function CodeLeaf(props: PlateLeafProps) {
    return (
        <PlateLeaf
            {...props}
            as="code"
            className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] whitespace-pre-wrap"
        />
    );
}
