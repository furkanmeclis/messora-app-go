import { useState } from 'react';

import { languageName } from '@/features/templates/languages';
import { useI18n } from '@/i18n/i18n';
import { NativeSheet, StateView } from '@/ui/kit';
import type { Workspace } from '@/workspace/workspaces';

import { useTemplates } from './api';
import type { Headers } from './media';
import type { FieldContact } from './template-fields';
import {
    categoryLabel,
    TemplateChooser,
    TemplateFill,
    type TemplateChoice,
} from './template-picker';

export type { TemplateChoice } from './template-picker';

/**
 * The template sender as a sheet, for screens without the chat's panel
 * (a new conversation, the contact panel): the approved templates of the
 * account, then the chosen one, filled in value by value.
 */
export function TemplateSheet({
    visible,
    onClose,
    accountId,
    contact,
    ws,
    headers,
    onSend,
    initialTemplateId,
}: {
    visible: boolean;
    onClose: () => void;
    accountId: string | undefined;
    /** Whose data the values can come from. */
    contact?: FieldContact | null;
    ws: Workspace;
    headers?: Headers;
    onSend: (choice: TemplateChoice) => void;
    initialTemplateId?: string;
}) {
    const { t } = useI18n();
    const templates = useTemplates(visible ? accountId : undefined);
    const [pickedId, setPickedId] = useState<string | null>(null);
    const chosenId = pickedId ?? initialTemplateId ?? null;
    const template = templates.data?.find((x) => x.id === chosenId) ?? null;
    const close = () => {
        setPickedId(null);
        onClose();
    };
    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            size="full"
            onBack={template ? () => setPickedId('') : undefined}
            title={template ? template.name : t('inbox.picker.title')}
            subtitle={
                template
                    ? `${categoryLabel(t, template.category)} · ${languageName(template.language)}`
                    : undefined
            }
            testID="template-sheet"
            scroll={false}
            padded={false}
        >
            {template ? (
                <TemplateFill
                    key={template.id}
                    template={template}
                    contact={contact}
                    ws={ws}
                    headers={headers}
                    onSend={(choice) => {
                        onSend(choice);
                        close();
                    }}
                />
            ) : chosenId && templates.isPending ? (
                <StateView kind="loading" />
            ) : (
                <TemplateChooser
                    accountId={visible ? accountId : undefined}
                    onPick={(x) => setPickedId(x.id)}
                />
            )}
        </NativeSheet>
    );
}
