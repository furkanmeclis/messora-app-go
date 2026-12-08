import { useCallback, useMemo, useRef, useState, type Ref } from 'react';
import { AccessibilityInfo } from 'react-native';

import { ApiError } from '@/api/errors';
import { useHaptics } from '@/design/haptics';
import { useI18n } from '@/i18n/i18n';

/** What a field offers to the form: go to it. */
export type FieldHandle = { focus: () => void };

/** A message for every wrong field; falsy for the ones that are fine. */
export type FieldProblems<K extends string> = Partial<
    Record<K, string | null | undefined | false>
>;

/**
 * The wrong fields of a form, kept in one place for `TextField`,
 * `FormTextField`, `MarkdownEditor` and `DateTimeField`:
 *
 * ```tsx
 * const errors = useFormErrors<'name' | 'phone'>();
 * const submit = () => {
 *     const ok = errors.check({
 *         name: !name.trim() && t('contacts.nameMissing'),
 *         phone: !valid(phone) && t('contacts.phoneInvalid'),
 *     });
 *     if (!ok) return;
 *     save.mutate(body, { onError: (e) => errors.fromApi(e, ['name', 'phone']) });
 * };
 * <TextField label={…} value={name} onChangeText={setName} {...errors.field('name')} />
 * ```
 *
 * `check` takes the problems in the order the fields have on the screen,
 * marks all of them, moves to the first one and gives an error haptic; it
 * answers whether the form is fine. A field's message goes away when the
 * person edits it.
 */
export function useFormErrors<K extends string>() {
    const { locale, t } = useI18n();
    const haptics = useHaptics();
    const [errors, setErrors] = useState<Partial<Record<K, string>>>({});
    const fields = useRef<Partial<Record<K, FieldHandle | null>>>({});
    const refs = useRef<Partial<Record<K, Ref<FieldHandle>>>>({});

    const show = useCallback(
        (problems: FieldProblems<K>) => {
            const wrong = (
                Object.entries(problems) as [K, string | null | undefined][]
            ).filter((e): e is [K, string] => Boolean(e[1]));
            setErrors(Object.fromEntries(wrong) as Partial<Record<K, string>>);
            const first = wrong[0];
            if (!first) return;
            haptics.error();
            AccessibilityInfo.announceForAccessibility(first[1]);
            // After the messages are laid out, so the scroll lands right.
            setTimeout(() => fields.current[first[0]]?.focus(), 60);
        },
        [haptics],
    );
    const clear = useCallback((key?: K) => {
        setErrors((prev) => {
            if (!key) return Object.keys(prev).length ? {} : prev;
            if (!prev[key]) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
        });
    }, []);

    return useMemo(() => {
        const refOf = (key: K) =>
            (refs.current[key] ??= (handle: FieldHandle | null) => {
                fields.current[key] = handle;
            });
        return {
            errors,
            /** How many fields are wrong. */
            count: Object.keys(errors).length,
            /** Marks the wrong fields; true when there are none. */
            check: (problems: FieldProblems<K>): boolean => {
                show(problems);
                return !Object.values(problems).some(Boolean);
            },
            /**
             * Marks the fields an API answer names. The API's own words are
             * English, so other languages get a general line. False when it
             * names none of them: show the error on the form instead.
             */
            fromApi: (
                err: unknown,
                known: readonly K[] | Record<string, K>,
            ): boolean => {
                if (!(err instanceof ApiError)) return false;
                const map: Record<string, K> = Array.isArray(known)
                    ? Object.fromEntries(known.map((k) => [k, k]))
                    : (known as Record<string, K>);
                const problems: FieldProblems<K> = {};
                for (const d of err.details) {
                    const key = d.field ? map[d.field] : undefined;
                    if (key && !problems[key])
                        problems[key] =
                            locale === 'en' && d.message
                                ? d.message
                                : t('ui.fieldInvalid');
                }
                if (!Object.keys(problems).length) return false;
                show(problems);
                return true;
            },
            /** Removes one message, or all of them. */
            clear,
            /** Spread into a field. */
            field: (key: K) => ({
                error: errors[key],
                onEdited: () => clear(key),
                // Read by React while it attaches the field.
                ref: refOf(key),
            }),
        };
    }, [errors, show, clear, locale, t]);
}
