import {
    FieldGroup,
    ListItem,
    Picker,
    RNHostView,
    Switch,
    Text as NativeText,
    type PickerItemValue,
} from '@expo/ui';
import {
    accessibilityAddTraits,
    listRowBackground,
    listRowInsets,
} from '@expo/ui/swift-ui/modifiers';
import { ChevronRight } from 'lucide-react-native';
import { NavigationContext } from 'expo-router/react-navigation';
import { useContext, useEffect, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { useTheme } from '@/design/theme';

import {
    AndroidForm,
    AndroidFormItem,
    AndroidFormSection,
} from './form-android';
import { NativeHost } from './host';
import { Notice, type NoticeTone } from './notice';
import { rowsOf } from './sections';
import { ChoiceMark } from './sheet-parts';
import { FieldError } from './text-field';

/**
 * A grouped, scrollable settings-style screen body: a SwiftUI `Form` on iOS
 * and Material 3 grouped lists on Android. Its children are `FormSection`s;
 * every row inside is a native view, so text follows dynamic type and the
 * system's contrast settings.
 *
 * ```tsx
 * <Form>
 *   <FormSection title={t('settings.account')}>
 *     <FormItem title={t('settings.profile')} chevron onPress={open} />
 *     <FormSwitch label={t('settings.haptics')} value={on} onValueChange={set} />
 *   </FormSection>
 * </Form>
 * ```
 */
export function Form({
    children,
    testID,
}: {
    children: ReactNode;
    testID?: string;
}) {
    useGroupedHeader();
    if (Platform.OS === 'android')
        return <AndroidForm testID={testID}>{children}</AndroidForm>;
    return (
        // The testID sits on a wrapper: Expo UI turns it into a modifier.
        <View testID={testID} style={{ flex: 1 }}>
            <NativeHost style={{ flex: 1 }} useViewportSizeMeasurement>
                <FieldGroup>{children}</FieldGroup>
            </NativeHost>
        </View>
    );
}

/** iOS's grouped background, behind a SwiftUI Form's sections. */
export const GROUPED_BACKGROUND = {
    light: '#F2F2F7',
    dark: '#000000',
} as const;

/**
 * On iOS the navigation bar takes the Form's grouped grey, so the large
 * title and the sections sit on one surface instead of a white band over
 * grey. Screens set only their title themselves (the stack layouts set the
 * colours), so this is applied once, and again when the theme changes.
 */
export function useGroupedHeader(on = true) {
    // The context, not useNavigation: a Form outside a navigator (tests,
    // previews) simply keeps the default bar.
    const navigation = useContext(NavigationContext);
    const { scheme } = useTheme();
    useEffect(() => {
        if (!on || Platform.OS !== 'ios' || !navigation) return;
        const bg = GROUPED_BACKGROUND[scheme];
        navigation.setOptions({
            headerStyle: { backgroundColor: bg },
            headerLargeStyle: { backgroundColor: bg },
            contentStyle: { backgroundColor: bg },
        });
    }, [on, navigation, scheme]);
}

/**
 * A titled group of rows with an optional footer note. Without rows it
 * draws nothing: no title, no footer (see `rowsOf`). Where the person can
 * add the first item, keep the section and give it the "Add" row.
 */
export function FormSection({
    title,
    footer,
    children,
    testID,
}: {
    title?: string;
    footer?: string;
    children?: ReactNode;
    testID?: string;
}) {
    if (!rowsOf(children).length) return null;
    if (Platform.OS === 'android')
        return (
            <AndroidFormSection title={title} footer={footer} testID={testID}>
                {children}
            </AndroidFormSection>
        );
    return (
        <FieldGroup.Section title={title} testID={testID}>
            {children}
            {footer ? (
                <FieldGroup.SectionFooter>
                    <NativeText>{footer}</NativeText>
                </FieldGroup.SectionFooter>
            ) : null}
        </FieldGroup.Section>
    );
}

export type FormItemTone = 'default' | 'accent' | 'destructive';

/**
 * One row: a title, an optional subtitle, a leading icon (any React Native
 * node, e.g. a lucide icon or an avatar) and a trailing value or node.
 * `chevron` marks rows that push a screen.
 *
 * Android: a long string value (or one with line breaks) goes under the
 * title instead of beside it, and a short one keeps a capped share of the
 * row (`valuePlacement`), so the title never wraps letter by letter.
 */
export function FormItem({
    title,
    subtitle,
    leading,
    trailing,
    chevron,
    tone = 'default',
    strong,
    selected,
    onPress,
    testID,
}: {
    title: string;
    subtitle?: string;
    leading?: ReactNode;
    /** A short value (shown muted) or a node. */
    trailing?: ReactNode;
    chevron?: boolean;
    tone?: FormItemTone;
    /** A semibold title, where the row also says something below it. */
    strong?: boolean;
    /** One of several choices (`FormChoice`): draws and reads as a radio. */
    selected?: boolean;
    onPress?: () => void;
    testID?: string;
}) {
    const { colors } = useTheme();
    const color =
        tone === 'destructive'
            ? colors.danger
            : tone === 'accent'
              ? colors.primary
              : undefined;
    if (Platform.OS === 'android')
        return (
            <AndroidFormItem
                title={title}
                subtitle={subtitle}
                leading={leading}
                trailing={trailing}
                color={color}
                strong={strong}
                selected={selected}
                onPress={onPress}
                testID={testID}
            />
        );
    const trailingNode =
        selected !== undefined ? (
            <ChoiceMark kind="radio" on={selected} />
        ) : typeof trailing === 'string' ? (
            <NativeText textStyle={{ color: colors.textMuted }}>
                {trailing}
            </NativeText>
        ) : (
            trailing
        );
    return (
        <ListItem
            testID={testID}
            onPress={onPress}
            modifiers={selected ? SELECTED : undefined}
            leading={leading}
            supportingText={subtitle}
            trailing={
                chevron && Platform.OS === 'ios' ? (
                    <ChevronRight color={colors.textMuted} size={16} />
                ) : (
                    trailingNode
                )
            }
        >
            <NativeText
                textStyle={
                    color || strong
                        ? {
                              ...(color ? { color } : null),
                              ...(strong ? { fontWeight: '600' } : null),
                          }
                        : undefined
                }
            >
                {title}
            </NativeText>
        </ListItem>
    );
}

const SELECTED = [accessibilityAddTraits(['isSelected'])];

/**
 * One of a few choices shown at once, each a row with a radio button: put
 * them all in one section whose title names the choice.
 */
export function FormChoice({
    title,
    subtitle,
    leading,
    selected,
    onPress,
    testID,
}: {
    title: string;
    subtitle?: string;
    leading?: ReactNode;
    selected: boolean;
    onPress: () => void;
    testID?: string;
}) {
    return (
        <FormItem
            testID={testID}
            title={title}
            subtitle={subtitle}
            leading={leading}
            selected={selected}
            onPress={onPress}
        />
    );
}

/** An on/off row (SwiftUI `Toggle`, Material 3 `Switch`). */
export function FormSwitch({
    label,
    value,
    onValueChange,
    disabled,
    testID,
}: {
    label: string;
    value: boolean;
    onValueChange: (value: boolean) => void;
    disabled?: boolean;
    testID?: string;
}) {
    return (
        <Switch
            label={label}
            value={value}
            onValueChange={onValueChange}
            disabled={disabled}
            testID={testID}
        />
    );
}

/**
 * A choice among a few options, shown as the platform's menu picker. Put
 * it in a section whose title names the choice.
 */
export function FormPicker<T extends PickerItemValue>({
    value,
    options,
    onChange,
    label,
    testID,
}: {
    value: T;
    options: readonly { value: T; label: string }[];
    onChange: (value: T) => void;
    /** Read by screen readers. */
    label: string;
    testID?: string;
}) {
    return (
        <Picker<T>
            selectedValue={value}
            onValueChange={onChange}
            appearance="menu"
            accessibilityLabel={label}
            testID={testID}
        >
            {options.map((o) => (
                <Picker.Item
                    key={String(o.value)}
                    label={o.label}
                    value={o.value}
                />
            ))}
        </Picker>
    );
}

/**
 * A `Notice` as its own block of a `Form`, usually the first one: what is
 * wrong with the form (`danger`), or what to know before filling it in.
 */
export function FormNotice(props: {
    title: string;
    body?: string;
    tone?: NoticeTone;
    action?: ReactNode;
    testID?: string;
}) {
    const row = (
        <RNHostView
            matchContents={{ vertical: true }}
            modifiers={
                Platform.OS === 'ios'
                    ? [
                          listRowBackground('transparent'),
                          listRowInsets({
                              top: 0,
                              bottom: 0,
                              leading: 0,
                              trailing: 0,
                          }),
                      ]
                    : undefined
            }
        >
            <View>
                <Notice {...props} />
            </View>
        </RNHostView>
    );
    return Platform.OS === 'ios' ? (
        <FieldGroup.Section>{row}</FieldGroup.Section>
    ) : (
        row
    );
}

/**
 * The error of a section's choice (nothing picked): its first row, in the
 * look of a field's error. Draw it only when there is one, so the section
 * does not count it as content: `{e ? <FormError>{e}</FormError> : null}`.
 */
export function FormError({
    children,
    testID,
}: {
    children: string;
    testID?: string;
}) {
    return (
        <RNHostView matchContents={{ vertical: true }}>
            <View style={{ paddingVertical: 4 }}>
                <FieldError testID={testID}>{children}</FieldError>
            </View>
        </RNHostView>
    );
}
