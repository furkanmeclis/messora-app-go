import {
    BarChart3,
    Bell,
    BookUser,
    Bot,
    Clock,
    Coins,
    FolderOpen,
    Inbox,
    LayoutTemplate,
    LifeBuoy,
    Megaphone,
    MessageCircleQuestion,
    Puzzle,
    Search,
    Send,
    Webhook,
    Workflow,
    Wrench,
    type LucideIcon,
} from 'lucide-react-native';

import type { MessageKey, Translate } from '@/i18n/translate';

import type { AssistantPart } from './logic';

/** The icon of a tool and an extension's declaration; words are in facts.ts. */

const ICONS: [RegExp, LucideIcon][] = [
    [/^search$/, Search],
    [/question/, MessageCircleQuestion],
    [/extension/, Puzzle],
    [/ai_profile|ai_mode/, Bot],
    [/support/, LifeBuoy],
    [/overview|insights|stats/, BarChart3],
    [/notification/, Bell],
    [/quiet_hours/, Clock],
    [/auto_reply/, Bot],
    [/meta_rates/, Coins],
    [/quick_repl/, Inbox],
    [/webhook/, Webhook],
    [/automation/, Workflow],
    [/campaign/, Megaphone],
    [/template|offer/, LayoutTemplate],
    [/media/, FolderOpen],
    [/message|phone_number/, Send],
    [/conversation/, Inbox],
    [/contact|tag|group|segment/, BookUser],
];

/**
 * An extension's privacy declaration on the approval card, a line each:
 * approving installs it and accepts the declaration for the workspace.
 */
export function privacyLines(
    t: Translate,
    ext: NonNullable<AssistantPart['extension']>,
): string[] {
    const p = ext.privacy;
    const lines = [
        t('assistant.approval.privacy', {
            name: ext.name,
            version: p.version,
        }),
        `${t('market.privacy.role')}: ${p.role}`,
        `${t('market.privacy.flows')}: ${
            p.flows.length === 0
                ? t('market.privacy.noFlows')
                : p.flows
                      .map(
                          (f) =>
                              `${f.purpose} (${f.data.join(', ')}${f.destination ? ` → ${f.destination}` : ''})`,
                      )
                      .join('; ')
        }`,
    ];
    if (p.stored.length > 0)
        lines.push(
            `${t('market.privacy.stored')}: ${p.stored
                .map(
                    (s) =>
                        `${s.purpose ?? s.data.join(', ')} (${t(`market.privacy.forms.${s.form}` as MessageKey)}, ${t(`market.privacy.retention.${s.retention}` as MessageKey)})`,
                )
                .join('; ')}`,
        );
    if (p.not_done.length > 0)
        lines.push(`${t('market.privacy.notDone')}: ${p.not_done.join('; ')}`);
    lines.push(`${t('market.privacy.responsibility')}: ${p.responsibility}`);
    lines.push(
        `${t(p.subprocessor ? 'market.privacy.subprocessor' : 'market.privacy.noSubprocessor')} ${t('assistant.approval.privacyAccept')}`,
    );
    return lines;
}

export const toolIcon = (name?: string): LucideIcon =>
    ICONS.find(([re]) => re.test(name ?? ''))?.[1] ?? Wrench;
