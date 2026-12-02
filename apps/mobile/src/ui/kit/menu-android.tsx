/**
 * Android menus for `ContextMenu` and `ActionMenu`: Material 3 dropdowns in
 * the kit's own host. Expo UI's community `MenuView` wraps the trigger in a
 * host sized to its content on both axes, so a list row inside it shrank
 * to its text (the pressed highlight covered half the row, a long title
 * pushed the time off the edge), and its host had no brand palette (the
 * menu followed the wallpaper and was nearly transparent on dark).
 *
 * Here the trigger stays plain React Native at its own size, and a host
 * laid over it holds only the popup, mounted while the menu is open.
 */
import {
    Box,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuPopup,
    SelectableDropdownMenuItem,
    Spacer,
    Text,
    type MenuShapePosition,
} from '@expo/ui/jetpack-compose';
import {
    fillMaxSize,
    height,
    verticalScroll,
} from '@expo/ui/jetpack-compose/modifiers';
import {
    Fragment,
    useCallback,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import {
    Pressable,
    StyleSheet,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import { useTheme } from '@/design/theme';

import { androidSurfaces } from './android-logic';
import { NativeHost } from './host';
import type { ContextMenuTrigger, MenuItem } from './menu';

/** Long enough for Compose's exit animation. */
const CLOSE_DELAY = 250;
const POPUP = { clippingEnabled: false };

/** Splits items into M3 expressive menu groups (`inline` items form one). */
export function menuGroups(
    items: readonly MenuItem[],
    prefix = '',
): { key: string; items: MenuItem[] }[] {
    const groups: { key: string; items: MenuItem[] }[] = [];
    let run: MenuItem[] = [];
    let runKey = `${prefix}^`;
    for (const item of items) {
        if (item.hidden) continue;
        if (item.inline && item.children?.length) {
            if (run.length) groups.push({ key: runKey, items: run });
            run = [];
            groups.push(...menuGroups(item.children, `${prefix}${item.id}/`));
            runKey = `${prefix}${item.id}$`;
        } else run.push(item);
    }
    if (run.length) groups.push({ key: runKey, items: run });
    return groups;
}

type Handlers = {
    onSelect: (id: string) => void;
    close: () => void;
};

function Groups({ items, ...h }: Handlers & { items: readonly MenuItem[] }) {
    const { colors, scheme } = useTheme();
    const container = androidSurfaces(colors, scheme).menu;
    const groups = menuGroups(items);
    return groups.map((g, gi) => (
        <Fragment key={g.key}>
            {gi > 0 ? <Spacer modifiers={[height(2)]} /> : null}
            <DropdownMenuGroup
                shapes={{ index: gi, count: groups.length }}
                containerColor={container}
                shadowElevation={8}
                tonalElevation={0}
            >
                {g.items.map((item, i) => (
                    <Item
                        key={item.id}
                        item={item}
                        shape={{ index: i, count: g.items.length }}
                        {...h}
                    />
                ))}
            </DropdownMenuGroup>
        </Fragment>
    ));
}

function Item({
    item,
    shape,
    onSelect,
    close,
}: Handlers & { item: MenuItem; shape: MenuShapePosition }) {
    const { colors } = useTheme();
    const [sub, setSub] = useState(false);
    const textColor = item.destructive ? colors.danger : colors.text;
    const label = (
        <Text color={textColor} style={{ typography: 'bodyLarge' }}>
            {item.title}
        </Text>
    );
    if (item.children?.length)
        return (
            <Box>
                <DropdownMenuItem
                    enabled={!item.disabled}
                    shape={shape}
                    elementColors={{
                        textColor,
                        disabledTextColor: colors.textMuted,
                    }}
                    onClick={() => setSub(true)}
                >
                    <DropdownMenuItem.Text>{label}</DropdownMenuItem.Text>
                </DropdownMenuItem>
                <DropdownMenuPopup
                    expanded={sub}
                    onDismissRequest={() => setSub(false)}
                    anchorPosition="end"
                    properties={POPUP}
                    modifiers={[verticalScroll()]}
                >
                    <Groups
                        items={item.children}
                        onSelect={onSelect}
                        close={() => {
                            setSub(false);
                            close();
                        }}
                    />
                </DropdownMenuPopup>
            </Box>
        );
    const onClick = () => {
        close();
        onSelect(item.id);
    };
    if (item.checked !== undefined)
        return (
            <SelectableDropdownMenuItem
                selected={item.checked}
                enabled={!item.disabled}
                shapes={shape}
                colors={{
                    containerColor: 'transparent',
                    textColor,
                    selectedContainerColor: colors.primarySoft,
                    selectedTextColor: colors.onPrimarySoft,
                    selectedLeadingIconColor: colors.onPrimarySoft,
                }}
                onClick={onClick}
            >
                <SelectableDropdownMenuItem.Text>
                    <Text
                        color={item.checked ? colors.onPrimarySoft : textColor}
                        style={{ typography: 'bodyLarge' }}
                    >
                        {item.title}
                    </Text>
                </SelectableDropdownMenuItem.Text>
                <SelectableDropdownMenuItem.SelectedLeadingIcon>
                    <Text
                        color={colors.onPrimarySoft}
                        style={{ typography: 'titleMedium' }}
                    >
                        ✓
                    </Text>
                </SelectableDropdownMenuItem.SelectedLeadingIcon>
            </SelectableDropdownMenuItem>
        );
    return (
        <DropdownMenuItem
            enabled={!item.disabled}
            shape={shape}
            elementColors={{ textColor, disabledTextColor: colors.textMuted }}
            onClick={onClick}
        >
            <DropdownMenuItem.Text>{label}</DropdownMenuItem.Text>
        </DropdownMenuItem>
    );
}

/** Open state with a short tail, so the popup's host outlives its exit. */
function useMenuState() {
    const [open, setOpen] = useState(false);
    const [mounted, setMounted] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(
        () => () => {
            if (timer.current) clearTimeout(timer.current);
        },
        [],
    );
    const show = useCallback(() => {
        if (timer.current) clearTimeout(timer.current);
        setMounted(true);
        setOpen(true);
    }, []);
    const close = useCallback(() => {
        setOpen(false);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setMounted(false), CLOSE_DELAY);
    }, []);
    return { open, mounted, show, close };
}

/** The popup over its trigger: a host that takes no touches. */
function MenuLayer({
    items,
    onSelect,
    open,
    close,
}: Handlers & { items: readonly MenuItem[]; open: boolean }) {
    return (
        <NativeHost style={StyleSheet.absoluteFill} pointerEvents="none">
            <Box modifiers={[fillMaxSize()]}>
                <DropdownMenuPopup
                    expanded={open}
                    onDismissRequest={close}
                    properties={POPUP}
                    modifiers={[verticalScroll()]}
                >
                    <Groups items={items} onSelect={onSelect} close={close} />
                </DropdownMenuPopup>
            </Box>
        </NativeHost>
    );
}

export function AndroidContextMenu({
    items,
    onSelect,
    children,
    style,
    testID,
}: {
    items: readonly MenuItem[];
    onSelect: (id: string) => void;
    children: (trigger: ContextMenuTrigger) => ReactNode;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}) {
    const m = useMenuState();
    return (
        <View style={style} testID={testID}>
            {children({ onLongPress: m.show })}
            {m.mounted ? (
                <MenuLayer
                    items={items}
                    onSelect={onSelect}
                    open={m.open}
                    close={m.close}
                />
            ) : null}
        </View>
    );
}

export function AndroidActionMenu({
    items,
    onSelect,
    label,
    children,
    testID,
}: {
    items: readonly MenuItem[];
    onSelect: (id: string) => void;
    label: string;
    children: ReactNode;
    testID?: string;
}) {
    const m = useMenuState();
    return (
        <View testID={testID}>
            <Pressable
                role="button"
                accessibilityLabel={label}
                accessibilityState={{ expanded: m.open }}
                onPress={m.show}
                android_disableSound
                style={{
                    minWidth: 36,
                    minHeight: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                {children}
            </Pressable>
            {m.mounted ? (
                <MenuLayer
                    items={items}
                    onSelect={onSelect}
                    open={m.open}
                    close={m.close}
                />
            ) : null}
        </View>
    );
}
