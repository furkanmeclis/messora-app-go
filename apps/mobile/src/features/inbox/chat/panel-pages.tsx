import { Search } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { languageName } from '@/features/templates/languages';
import { useI18n } from '@/i18n/i18n';
import type { Workspace } from '@/workspace/workspaces';

import { useContact, useTemplates } from '../api';
import { HandoffForm } from '../handoff-form';
import type { Headers } from '../media';
import { OfferPicker } from '../offer-picker';
import type { QuickReply } from '../quick-replies';
import { QuickRepliesList, type QuickDraft } from '../quick-replies-list';
import {
    categoryLabel,
    TemplateChooser,
    TemplateFill,
    type TemplateChoice,
} from '../template-picker';
import { HeadButton, PanelHeader, type PanelPage } from './attach-panel';
import type { Dock } from './use-dock';

type PanelDock = Dock<PanelPage>;

function PageScroll({ children }: { children: ReactNode }) {
    const { spacing } = useTheme();
    return (
        <ScrollView
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
                flexGrow: 1,
                paddingHorizontal: spacing.lg,
                paddingBottom: spacing.lg,
                width: '100%',
                maxWidth: 720,
                alignSelf: 'center',
            }}
        >
            {children}
        </ScrollView>
    );
}

/** Choose a template, then fill it in with the customer's data at hand. */
export function TemplatesPage({
    dock,
    c,
    ws,
    headers,
    initialId,
    onBack,
    onSend,
}: {
    dock: PanelDock;
    c: Schemas['Conversation'];
    ws: Workspace;
    headers?: Headers;
    /** Opens on this one (an offer's template). */
    initialId?: string;
    onBack: () => void;
    onSend: (choice: TemplateChoice) => void;
}) {
    const { t } = useI18n();
    const can = useCan();
    const account = c.phone_number.account_id;
    const templates = useTemplates(account);
    const contact = useContact(can('contacts.read') ? c.contact.id : undefined);
    const [id, setId] = useState(initialId ?? '');
    const template = templates.data?.find((x) => x.id === id);
    if (template)
        return (
            <>
                <PanelHeader
                    dock={dock}
                    fixed
                    title={template.name}
                    subtitle={`${categoryLabel(t, template.category)} · ${languageName(template.language)}`}
                    onBack={() => setId('')}
                />
                <TemplateFill
                    key={template.id}
                    template={template}
                    // The conversation knows the name and number at once.
                    contact={contact.data ?? c.contact}
                    ws={ws}
                    headers={headers}
                    onSend={onSend}
                />
            </>
        );
    return (
        <>
            <PanelHeader
                dock={dock}
                title={t('inbox.picker.title')}
                onBack={onBack}
                right={
                    dock.expanded ? undefined : (
                        <HeadButton
                            testID="panel-search"
                            icon={Search}
                            label={t('common.search')}
                            onPress={dock.expand}
                        />
                    )
                }
            />
            <TemplateChooser
                accountId={account}
                search={dock.expanded}
                onPick={(x) => {
                    setId(x.id);
                    if (!dock.expanded) dock.expand();
                }}
            />
        </>
    );
}

export function QuickPage({
    dock,
    onBack,
    onPick,
}: {
    dock: PanelDock;
    onBack: () => void;
    onPick: (reply: QuickReply) => void;
}) {
    const { t } = useI18n();
    const [editing, setEditing] = useState<QuickDraft | null>(null);
    // The form is always tall: its fields need the keyboard.
    const edit = (draft: QuickDraft | null) => {
        if (draft && !editing && !dock.expanded) dock.expand();
        setEditing(draft);
    };
    return (
        <>
            <PanelHeader
                dock={dock}
                fixed={Boolean(editing)}
                title={
                    editing
                        ? editing.id
                            ? t('inbox.quick.edit')
                            : t('inbox.quick.add')
                        : t('inbox.quick.title')
                }
                onBack={
                    editing
                        ? () => {
                              setEditing(null);
                              dock.collapse();
                          }
                        : onBack
                }
            />
            <PageScroll>
                <QuickRepliesList
                    editing={editing}
                    onEditing={edit}
                    onPick={onPick}
                />
            </PageScroll>
        </>
    );
}

export function OffersPage({
    dock,
    windowOpen,
    onBack,
    onSend,
    onTemplate,
}: {
    dock: PanelDock;
    windowOpen: boolean;
    onBack: () => void;
    onSend: (body: Record<string, unknown>, preview: string) => void;
    onTemplate: (templateId: string) => void;
}) {
    const { t } = useI18n();
    const [picked, setPicked] = useState<Schemas['Offer'] | null>(null);
    return (
        <>
            <PanelHeader
                dock={dock}
                title={picked?.title ?? t('inbox.attach.offers')}
                onBack={picked ? () => setPicked(null) : onBack}
            />
            <PageScroll>
                <OfferPicker
                    picked={picked}
                    onPicked={(o) => {
                        setPicked(o);
                        // The picture and the text fit on the tall panel.
                        if (o && !dock.expanded) dock.expand();
                    }}
                    windowOpen={windowOpen}
                    onSend={onSend}
                    onTemplate={onTemplate}
                />
            </PageScroll>
        </>
    );
}

export function HandoffPage({
    dock,
    c,
    onBack,
}: {
    dock: PanelDock;
    c: Schemas['Conversation'];
    onBack: () => void;
}) {
    const { t } = useI18n();
    return (
        <>
            <PanelHeader
                dock={dock}
                fixed
                title={t('inbox.actions.handoffTitle')}
                onBack={onBack}
            />
            <PageScroll>
                <View style={{ paddingTop: 8 }}>
                    <HandoffForm c={c} onDone={dock.close} />
                </View>
            </PageScroll>
        </>
    );
}
