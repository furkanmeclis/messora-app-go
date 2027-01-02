import {
    CircleHelp,
    Trash2,
    TriangleAlert,
    type LucideIcon,
} from 'lucide-react-native';
import {
    createContext,
    useCallback,
    useContext,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { Alert } from 'react-native';

import { useT } from '@/i18n/i18n';

import type { IconTone } from './icon-box';
import { anySheetOpen } from './open-sheets';
import { NativeSheet } from './sheet';
import { SheetText } from './sheet-parts';

export type ConfirmOptions = {
    /** What happens, as a question ("Delete this label?"). */
    title: string;
    /** The thing it happens to, by name. */
    name?: string;
    /** What follows from it. */
    body?: string;
    confirmLabel: string;
    /** Where a plain "Cancel" could mean either answer. */
    cancelLabel?: string;
    /** Stops or undoes something: red, with a warning sign. */
    destructive?: boolean;
    /** Takes something away for good: red, with a bin. Give its `name`. */
    deletes?: boolean;
    /** In place of those signs. */
    icon?: LucideIcon;
    tone?: IconTone;
    /** The confirming button's id. */
    testID?: string;
};

type Ask = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask | null>(null);

/** The system's own dialog: over an open sheet no second sheet can open. */
function systemConfirm(o: ConfirmOptions, cancel: string): Promise<boolean> {
    return new Promise((resolve) =>
        Alert.alert(
            o.title,
            [o.name, o.body].filter(Boolean).join('\n\n') || undefined,
            [
                {
                    text: o.cancelLabel ?? cancel,
                    style: 'cancel',
                    onPress: () => resolve(false),
                },
                {
                    text: o.confirmLabel,
                    style:
                        o.destructive || o.deletes ? 'destructive' : 'default',
                    onPress: () => resolve(true),
                },
            ],
            { cancelable: true, onDismiss: () => resolve(false) },
        ),
    );
}

/** Draws the questions of `useConfirm`. Once, around the app. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
    const t = useT();
    const [asked, setAsked] = useState<ConfirmOptions | null>(null);
    const [open, setOpen] = useState(false);
    const answer = useRef<((ok: boolean) => void) | null>(null);
    const ask = useCallback<Ask>(
        (options) => {
            if (anySheetOpen())
                return systemConfirm(options, t('common.cancel'));
            return new Promise((resolve) => {
                answer.current?.(false);
                answer.current = resolve;
                setAsked(options);
                setOpen(true);
            });
        },
        [t],
    );
    const settle = (ok: boolean) => {
        setOpen(false);
        answer.current?.(ok);
        answer.current = null;
    };
    const red = asked?.destructive || asked?.deletes;
    const sign = asked?.icon ?? (asked?.deletes ? Trash2 : undefined);
    return (
        <ConfirmContext.Provider value={ask}>
            {children}
            {asked ? (
                <NativeSheet
                    visible={open}
                    onClose={() => settle(false)}
                    title={asked.title}
                    subtitle={asked.name}
                    icon={sign ?? (red ? TriangleAlert : CircleHelp)}
                    iconTone={asked.tone ?? (red ? 'danger' : 'primary')}
                    secondaryAction={{
                        label: asked.cancelLabel ?? t('common.cancel'),
                        onPress: () => settle(false),
                        testID: 'confirm-cancel',
                    }}
                    action={{
                        label: asked.confirmLabel,
                        icon: sign,
                        destructive: red,
                        onPress: () => settle(true),
                        testID: asked.testID ?? 'confirm-ok',
                    }}
                    testID="confirm-sheet"
                >
                    {asked.body ? <SheetText>{asked.body}</SheetText> : null}
                </NativeSheet>
            ) : null}
        </ConfirmContext.Provider>
    );
}

/**
 * `if (await confirm({ title, name, confirmLabel, deletes: true })) …`
 * A sheet with the bin and the name of what goes; over an open sheet (where
 * no second one can open) the system's dialog with the same words.
 */
export function useConfirm(): Ask {
    const t = useT();
    const ask = useContext(ConfirmContext);
    return useCallback<Ask>(
        (options) =>
            ask ? ask(options) : systemConfirm(options, t('common.cancel')),
        [ask, t],
    );
}
