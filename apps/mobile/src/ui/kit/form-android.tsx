/**
 * The Android (Jetpack Compose) side of `Form`, `FormSection` and
 * `FormItem`. Expo UI's universal `FieldGroup` recognises only its own
 * section and row types: the kit's wrappers became rows of an implicit
 * section, and every `FormItem` a `ListItem` inside another `ListItem`,
 * so a section drew as a card of separate filled boxes with a double
 * inset. Here a section is one card whose rows are flat and divided by
 * hairlines, as in Material's grouped lists.
 */
import { RNHostView } from '@expo/ui';
import {
    Box,
    Column,
    HorizontalDivider,
    LazyColumn,
    ListItem,
    Text,
} from '@expo/ui/jetpack-compose';
import {
    background,
    clickable,
    clip,
    fillMaxSize,
    fillMaxWidth,
    padding,
    Shapes,
    testID as testIDModifier,
} from '@expo/ui/jetpack-compose/modifiers';
import {
    Children,
    cloneElement,
    createContext,
    Fragment,
    isValidElement,
    useContext,
    useLayoutEffect,
    useState,
    type ReactElement,
    type ReactNode,
} from 'react';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';

import {
    androidSurfaces,
    subtitleLines,
    valuePlacement,
} from './android-logic';
import { NativeHost } from './host';

const ROW_PADDING = { start: 16, top: 12, end: 16, bottom: 12 };

export function AndroidForm({
    children,
    testID,
}: {
    children: ReactNode;
    testID?: string;
}) {
    const { colors, scheme } = useTheme();
    const page = androidSurfaces(colors, scheme).page;
    return (
        <View testID={testID} style={{ flex: 1, backgroundColor: page }}>
            <NativeHost style={{ flex: 1 }} useViewportSizeMeasurement>
                <LazyColumn
                    verticalArrangement={{ spacedBy: 20 }}
                    contentPadding={{ start: 16, end: 16, top: 16, bottom: 32 }}
                    modifiers={[fillMaxSize(), background(page)]}
                >
                    {children}
                </LazyColumn>
            </NativeHost>
        </View>
    );
}

/** The section's rows, with fragments opened and empty slots dropped. */
function flatRows(children: ReactNode): ReactNode[] {
    const rows: ReactNode[] = [];
    Children.forEach(children, (child) => {
        if (child == null || typeof child === 'boolean') return;
        if (isValidElement(child) && child.type === Fragment) {
            rows.push(
                ...flatRows((child.props as { children?: ReactNode }).children),
            );
            return;
        }
        rows.push(child);
    });
    return rows;
}

type HostViewProps = {
    matchContents?: boolean | { vertical?: boolean; horizontal?: boolean };
};

/**
 * A React Native view in a row takes the row's width and its own height:
 * with both axes from the content, `flex` children collapse and long text
 * (or a template preview) runs past the card's edge.
 */
function fitHostView(row: ReactNode): ReactNode {
    if (!isValidElement(row) || row.type !== RNHostView) return row;
    const el = row as ReactElement<HostViewProps>;
    return cloneElement(el, { matchContents: { vertical: true } });
}

/**
 * Lets a `FormItem` tell its row that it brings its own padding (a Compose
 * `ListItem` has it), so the row pads only the other rows: switches,
 * pickers, text fields and React Native views. Works through any
 * component that wraps a `FormItem`.
 */
const RowContext = createContext<((selfPadded: boolean) => void) | null>(null);

function AndroidRow({ children }: { children: ReactNode }) {
    const [selfPadded, setSelfPadded] = useState(false);
    const p = ROW_PADDING;
    return (
        <RowContext.Provider value={setSelfPadded}>
            <Box
                contentAlignment="centerStart"
                modifiers={
                    selfPadded
                        ? [fillMaxWidth()]
                        : [
                              fillMaxWidth(),
                              padding(p.start, p.top, p.end, p.bottom),
                          ]
                }
            >
                {children}
            </Box>
        </RowContext.Provider>
    );
}

export function AndroidFormSection({
    title,
    footer,
    children,
    testID,
}: {
    title?: string;
    footer?: string;
    children: ReactNode;
    testID?: string;
}) {
    const { colors, scheme } = useTheme();
    const s = androidSurfaces(colors, scheme);
    const rows = flatRows(children);
    return (
        <Column
            modifiers={[
                fillMaxWidth(),
                ...(testID ? [testIDModifier(testID)] : []),
            ]}
        >
            {title ? (
                <Text
                    color={colors.primary}
                    style={{ typography: 'titleSmall' }}
                    modifiers={[padding(16, 0, 16, 8)]}
                >
                    {title}
                </Text>
            ) : null}
            {rows.length ? (
                <Column
                    modifiers={[
                        fillMaxWidth(),
                        clip(Shapes.RoundedCorner(20)),
                        background(s.card),
                    ]}
                >
                    {rows.map((row, i) => (
                        <Fragment
                            key={
                                isValidElement(row) && row.key != null
                                    ? String(row.key)
                                    : i
                            }
                        >
                            {i > 0 ? (
                                <HorizontalDivider
                                    color={s.divider}
                                    thickness={1}
                                    modifiers={[padding(16, 0, 0, 0)]}
                                />
                            ) : null}
                            <AndroidRow>{fitHostView(row)}</AndroidRow>
                        </Fragment>
                    ))}
                </Column>
            ) : null}
            {footer ? (
                <Text
                    color={colors.textMuted}
                    style={{ typography: 'bodySmall' }}
                    modifiers={[padding(16, 8, 16, 0)]}
                >
                    {footer}
                </Text>
            ) : null}
        </Column>
    );
}

function Subtitle({ lines, color }: { lines: string[]; color: string }) {
    return (
        <Column>
            {lines.map((line, i) => {
                const max = subtitleLines(line);
                return (
                    <Text
                        key={i}
                        color={color}
                        style={{ typography: 'bodyMedium' }}
                        maxLines={max}
                        overflow={max ? 'ellipsis' : undefined}
                    >
                        {line}
                    </Text>
                );
            })}
        </Column>
    );
}

export function AndroidFormItem({
    title,
    subtitle,
    leading,
    trailing,
    color,
    onPress,
    testID,
}: {
    title: string;
    subtitle?: string;
    leading?: ReactNode;
    trailing?: ReactNode;
    color?: string;
    onPress?: () => void;
    testID?: string;
}) {
    const { colors } = useTheme();
    const register = useContext(RowContext);
    useLayoutEffect(() => {
        register?.(true);
        return () => register?.(false);
    }, [register]);

    const value = typeof trailing === 'string' ? trailing : null;
    const place = value ? valuePlacement(title, value) : null;
    const lines = [
        ...(place?.at === 'subtitle' && value ? value.trim().split('\n') : []),
        ...(subtitle ? subtitle.split('\n') : []),
    ];
    const trailingNode =
        value && place?.at === 'trailing' ? (
            <Text
                color={colors.textMuted}
                style={{ typography: 'bodyMedium', textAlign: 'end' }}
                maxLines={1}
                overflow="ellipsis"
                modifiers={[fillMaxWidth(place.fraction)]}
            >
                {value}
            </Text>
        ) : value ? null : (
            trailing
        );
    return (
        <ListItem
            colors={{
                containerColor: 'transparent',
                supportingContentColor: colors.textMuted,
            }}
            modifiers={[
                fillMaxWidth(),
                ...(onPress ? [clickable(onPress)] : []),
                ...(testID ? [testIDModifier(testID)] : []),
            ]}
        >
            <ListItem.HeadlineContent>
                <Text
                    color={color ?? colors.text}
                    style={{ typography: 'bodyLarge' }}
                    // Beside a value the title keeps two lines at most; on
                    // its own row it wraps like any text.
                    maxLines={trailingNode != null ? 2 : undefined}
                    overflow={trailingNode != null ? 'ellipsis' : undefined}
                >
                    {title}
                </Text>
            </ListItem.HeadlineContent>
            {lines.length ? (
                <ListItem.SupportingContent>
                    <Subtitle lines={lines} color={colors.textMuted} />
                </ListItem.SupportingContent>
            ) : null}
            {leading != null ? (
                <ListItem.LeadingContent>{leading}</ListItem.LeadingContent>
            ) : null}
            {trailingNode != null ? (
                <ListItem.TrailingContent>
                    {trailingNode}
                </ListItem.TrailingContent>
            ) : null}
        </ListItem>
    );
}
