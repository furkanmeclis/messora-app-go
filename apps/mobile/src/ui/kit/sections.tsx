import {
    Children,
    Fragment,
    isValidElement,
    type ReactElement,
    type ReactNode,
} from 'react';

/**
 * The rows a section really has: fragments opened, empty slots (`null`,
 * `false`, `''`) dropped. A section without rows draws nothing, its title
 * included (`FormSection`, `GroupBox`, `SheetSection`).
 *
 * A component that renders nothing still counts as a row, since only React
 * knows what it returns: write the condition in the section's children
 * (`{items.length ? <Rows /> : null}`), not inside the component.
 */
export function rowsOf(children: ReactNode): ReactNode[] {
    const rows: ReactNode[] = [];
    Children.forEach(children, (child) => {
        if (child == null || typeof child === 'boolean' || child === '') return;
        if (isValidElement(child) && child.type === Fragment) {
            rows.push(
                ...rowsOf(
                    (child as ReactElement<{ children?: ReactNode }>).props
                        .children,
                ),
            );
            return;
        }
        rows.push(child);
    });
    return rows;
}

/** A stable key for a row that came out of `rowsOf`. */
export function rowKey(row: ReactNode, index: number): string | number {
    return isValidElement(row) && row.key != null ? String(row.key) : index;
}
