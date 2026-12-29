import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react-native';

import { unwrap, type Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { FormChoice, FormItem, FormSection, useToast } from '@/ui/kit';

import { InfoRow, openWeb } from './common';

type AutoReplies = Schemas['AutoReplies'];
type Mode = AutoReplies['mode'];

const MODES = [
    { mode: 'off', title: 'settings.autoRepliesOff' },
    { mode: 'label', title: 'settings.autoRepliesLabel' },
    { mode: 'apply', title: 'settings.autoRepliesApply' },
] as const;

const hasEffect = (e: AutoReplies['effects']) =>
    e.unread ||
    e.notifications ||
    e.campaign ||
    e.automation ||
    Boolean(e.tag_id);

/**
 * What happens with customers' automatic greeting and away messages, for
 * the whole workspace. How they are recognised, the effects and numbers
 * with settings of their own are for the web panel.
 */
export function AutoRepliesSection({ editable }: { editable: boolean }) {
    const { t } = useI18n();
    const { api, ws } = useApi();
    const { colors } = useTheme();
    const toast = useToast();
    const queryClient = useQueryClient();
    const key = qk.autoReplies(ws.id);
    // Older servers do not have it: the section is then left out.
    const settings = useQuery({
        queryKey: key,
        retry: false,
        queryFn: async () =>
            (await unwrap(api.GET('/settings/auto-replies'))).data,
    });
    const save = useMutation({
        mutationFn: async (mode: Mode) => {
            // On top of what is stored now, not of what was read earlier:
            // everything but the mode stays as it is.
            const now = (await unwrap(api.GET('/settings/auto-replies'))).data;
            return (
                await unwrap(
                    api.PUT('/settings/auto-replies', {
                        body: {
                            mode,
                            detection: now.detection,
                            effects: now.effects,
                        },
                    }),
                )
            ).data;
        },
        onSuccess: (s) => {
            queryClient.setQueryData(key, s);
            toast.show(t('common.saved'), 'success');
            // The chat offers the correction only while it is on.
            void queryClient.invalidateQueries({
                queryKey: qk.conversations(ws.id),
            });
        },
        onError: (err) => {
            toast.show(errorMessage(t, err), 'error');
            void queryClient.invalidateQueries({ queryKey: key });
        },
    });
    const s = settings.data;
    if (!s) return null;
    // The choice shows at once, and goes back when it was not saved.
    const mode = save.isPending ? save.variables : s.mode;
    const own = s.overridden_numbers.length;
    const footer = [
        t('settings.autoRepliesFooter'),
        own ? t('settings.autoRepliesNumbers', { count: own }) : '',
    ]
        .filter(Boolean)
        .join(' ');
    if (!editable)
        return (
            <FormSection title={t('settings.autoReplies')} footer={footer}>
                <InfoRow
                    testID="auto-replies-mode"
                    label={t('settings.autoReplies')}
                    value={t(MODES.find((m) => m.mode === s.mode)!.title)}
                />
            </FormSection>
        );
    return (
        <FormSection title={t('settings.autoReplies')} footer={footer}>
            {MODES.map((m) => (
                <FormChoice
                    key={m.mode}
                    testID={`auto-replies-${m.mode}`}
                    title={t(m.title)}
                    subtitle={
                        m.mode !== 'apply'
                            ? undefined
                            : hasEffect(s.effects)
                              ? t('settings.autoRepliesApplyHint')
                              : t('settings.autoRepliesNoEffects')
                    }
                    selected={mode === m.mode}
                    onPress={() => {
                        if (save.isPending || m.mode === s.mode) return;
                        if (m.mode === 'apply' && !hasEffect(s.effects))
                            toast.show(
                                t('settings.autoRepliesNoEffects'),
                                'error',
                            );
                        else save.mutate(m.mode);
                    }}
                />
            ))}
            <FormItem
                testID="auto-replies-web"
                title={t('settings.autoRepliesDetails')}
                tone="accent"
                leading={<ExternalLink color={colors.primary} size={18} />}
                onPress={() => void openWeb(ws, '/settings/auto-replies')}
            />
        </FormSection>
    );
}
