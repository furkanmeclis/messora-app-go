import type { Metadata } from 'next';
import { cache } from 'react';
import Link from 'next/link';
import { MessageSquare, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { getT } from '@/i18n/server';
import { contactAddress } from '@/lib/contact-label';
import { api, ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type {
    Contact,
    ContactGroup,
    Conversation,
    Note,
    Schemas,
    Tag,
    Template,
} from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { WriteToContact } from './write-to-contact';
import { AIProfileCard } from './ai-profile-card';
import { contactName, UUID_RE as UUID } from '../shared';
import {
    ConsentCard,
    ConsentHistoryCard,
    ContactForm,
    ContactFacts,
    DeleteContactButton,
    NotesCard,
} from './contact-detail';

export async function generateMetadata({
    params,
}: {
    params: Promise<{ contactId: string }>;
}): Promise<Metadata> {
    const [t, contact] = await Promise.all([
        getT(),
        params.then((p) => loadContact(p.contactId)).catch(() => null),
    ]);
    return {
        title: contact
            ? contactName(t, contact)
            : t('contacts.detail.metaTitle'),
    };
}

const loadContact = cache(async (id: string): Promise<Contact | null> => {
    if (!UUID.test(id)) return null;
    try {
        return (await api<Contact>(`/contacts/${id}`)).data;
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
    }
});

/** The contact's inbox conversation, when the user may see one. */
async function findConversation(
    contact: Contact,
): Promise<Conversation | undefined> {
    const q = new URLSearchParams({
        contact_id: contact.id,
        limit: '10',
    });
    return api<Conversation[]>(`/conversations?${q}`)
        .then((r) => r.data.find((c) => c.contact.id === contact.id))
        .catch(() => undefined);
}

/** What a first message needs: the default number and its approved templates. */
async function firstMessage(): Promise<{
    phoneNumberId: string | null;
    templates: Template[];
}> {
    const phones = await api<Schemas['PhoneNumber'][]>(
        '/channels/phone-numbers',
    )
        .then((r) => r.data)
        .catch(() => []);
    const phone = phones.find((p) => p.is_default) ?? phones[0];
    if (!phone) return { phoneNumberId: null, templates: [] };
    const templates = await api<Template[]>(
        `/templates?status=APPROVED&account_id=${phone.account_id}`,
    )
        .then((r) => r.data)
        .catch(() => []);
    return { phoneNumberId: phone.id, templates };
}

export default async function ContactPage({
    params,
}: {
    params: Promise<{ contactId: string }>;
}) {
    const me = await requirePermission('contacts.read');
    const { contactId } = await params;
    const contact = await loadContact(contactId);
    const t = await getT();
    if (!contact) {
        return (
            <Empty className="py-16">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <UserX />
                    </EmptyMedia>
                    <EmptyTitle>{t('contacts.detail.notFound')}</EmptyTitle>
                    <EmptyDescription>
                        {t('contacts.detail.notFoundHint')}
                    </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                    <Button variant="outline" asChild>
                        <Link href="/contacts">
                            {t('contacts.detail.back')}
                        </Link>
                    </Button>
                </EmptyContent>
            </Empty>
        );
    }
    const canInbox =
        can(me, 'conversations.read') || can(me, 'conversations.read_all');
    const [notes, tags, groups, conversation, consentEvents] =
        await Promise.all([
            api<Note[]>(`/contacts/${contact.id}/notes`).then((r) => r.data),
            api<Tag[]>('/tags').then((r) => r.data),
            api<ContactGroup[]>('/groups').then((r) => r.data),
            canInbox ? findConversation(contact) : Promise.resolve(undefined),
            api<Schemas['ConsentEvent'][]>(
                `/contacts/${contact.id}/consent-events`,
            )
                .then((r) => r.data)
                .catch(() => null),
        ]);
    const canUpdate = can(me, 'contacts.update');
    // Nobody wrote yet: the first message can start here.
    const write =
        !conversation && canInbox && can(me, 'messages.send') && contact.phone
            ? await firstMessage()
            : null;

    return (
        <>
            <PageHeading
                title={contactName(t, contact)}
                description={contactAddress(contact)}
                actions={
                    <div className="flex flex-wrap gap-2">
                        {write && (
                            <WriteToContact
                                contactId={contact.id}
                                contact={contact}
                                optedOut={contact.opted_out}
                                {...write}
                            />
                        )}
                        {conversation && (
                            <Button variant="outline" asChild>
                                <Link
                                    href={`/inbox?status=all&c=${conversation.id}`}
                                >
                                    <MessageSquare />{' '}
                                    {t('contacts.detail.openConversation')}
                                </Link>
                            </Button>
                        )}
                        {can(me, 'contacts.delete') && (
                            <DeleteContactButton
                                id={contact.id}
                                name={contactName(t, contact)}
                            />
                        )}
                    </div>
                }
            />
            <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
                <ContactForm
                    key={contact.updated_at}
                    contact={contact}
                    tags={tags.map((t) => ({
                        id: t.id,
                        name: t.name,
                        color: t.color,
                    }))}
                    groups={groups.map((g) => ({ id: g.id, name: g.name }))}
                    canUpdate={canUpdate}
                />
                <div className="space-y-6">
                    <AIProfileCard contact={contact} canUpdate={canUpdate} />
                    <ContactFacts contact={contact} />
                    <ConsentCard
                        key={contact.updated_at}
                        contact={contact}
                        canUpdate={canUpdate}
                    />
                    <ConsentHistoryCard events={consentEvents} />
                    <NotesCard
                        contactId={contact.id}
                        notes={notes}
                        canUpdate={canUpdate}
                    />
                </div>
            </div>
        </>
    );
}
