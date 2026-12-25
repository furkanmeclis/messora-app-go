'use client';

import { useState, useTransition } from 'react';
import { Pencil } from 'lucide-react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { Contact, Tag } from '@/lib/types';
import { TagChip } from '../contacts/tag-chip';
import { TagsInput } from '../contacts/tags-input';
import { contactTagsAction, tagsAction } from './actions';

/** The customer's tags in the side panel, changed without leaving the chat. */
export function ContactTags({
    contactId,
    tags,
    canEdit,
}: {
    contactId: string;
    tags: Contact['tags'];
    canEdit: boolean;
}) {
    const t = useT();
    const [draft, setDraft] = useState<string[] | null>(null);
    const [all, setAll] = useState<Pick<Tag, 'name' | 'color'>[]>(tags);
    const [pending, start] = useTransition();
    const edit = () => {
        setDraft(tags.map((x) => x.name));
        void tagsAction().then((r) => {
            if (r.ok) setAll(r.data);
        });
    };
    return (
        <section className="space-y-1.5" data-testid="contact-tags">
            <div className="flex min-h-7 items-center justify-between gap-2">
                <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    {t('inbox.panel.tags')}
                </h3>
                {canEdit && !draft && (
                    <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        aria-label={t('inbox.panel.editTags')}
                        title={t('inbox.panel.editTags')}
                        onClick={edit}
                    >
                        <Pencil />
                    </Button>
                )}
            </div>
            {draft ? (
                <div className="space-y-2">
                    <Label htmlFor="contact-tags" className="sr-only">
                        {t('inbox.panel.tags')}
                    </Label>
                    <TagsInput
                        id="contact-tags"
                        value={draft}
                        onChange={setDraft}
                        suggestions={all}
                    />
                    <div className="flex gap-2">
                        <Button
                            size="sm"
                            disabled={pending}
                            onClick={() =>
                                start(async () => {
                                    if (
                                        notify(
                                            await contactTagsAction(
                                                contactId,
                                                draft,
                                            ),
                                        )
                                    )
                                        setDraft(null);
                                })
                            }
                        >
                            {pending && <Spinner />} {t('common.save')}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDraft(null)}
                        >
                            {t('common.cancel')}
                        </Button>
                    </div>
                </div>
            ) : tags.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                    {tags.map((tag) => (
                        <TagChip
                            key={tag.id}
                            name={tag.name}
                            color={tag.color}
                        />
                    ))}
                </div>
            ) : (
                <p className="text-sm text-muted-foreground">
                    {t('inbox.panel.noTags')}
                </p>
            )}
        </section>
    );
}
