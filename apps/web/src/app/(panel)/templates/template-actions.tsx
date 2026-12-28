'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { CopyPlus, Megaphone, PencilLine, Trash2 } from 'lucide-react';
import { notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import { templateKey } from '@/lib/templates';
import type { Template } from '@/lib/types';
import { deleteTemplateAction } from './actions';
import { isRejected } from './template-labels';

/** What the member may do with templates. */
export type TemplateRights = {
    /** Deletes and tags them. */
    manage: boolean;
    /** Submits and edits them; without `manage` the company may have to
     * approve it first. */
    create: boolean;
    /** The builder can be opened (it needs the WhatsApp accounts). */
    canCopy: boolean;
    canCampaign: boolean;
};

export function CampaignButton({ template }: { template: Template }) {
    const t = useT();
    if (template.status.toUpperCase() !== 'APPROVED') return null;
    return (
        <Button asChild size="sm">
            <Link
                href={`/campaigns/new?template=${encodeURIComponent(templateKey(template))}`}
            >
                <Megaphone /> {t('templates.list.useInCampaign')}
            </Link>
        </Button>
    );
}

/**
 * Opens the builder with this template's content under a new name. For a
 * rejected one that is how a corrected version is submitted.
 */
export function CopyButton({ template }: { template: Template }) {
    const t = useT();
    const rejected = isRejected(template);
    return (
        <Button
            asChild
            size="sm"
            variant={rejected ? 'default' : 'outline'}
            data-testid="template-start-from"
        >
            <Link href={`/templates/new?copy=${template.id}`}>
                {rejected ? <PencilLine /> : <CopyPlus />}{' '}
                {t(
                    rejected
                        ? 'templates.list.copy'
                        : 'templates.list.startFrom',
                )}
            </Link>
        </Button>
    );
}

export function DeleteTemplate({
    template,
    onDeleted,
}: {
    template: Template;
    onDeleted?: () => void;
}) {
    const t = useT();
    const names = { name: template.name, language: template.language };
    const { guard } = useReauth();
    const [open, setOpen] = useState(false);
    const [pending, startTransition] = useTransition();
    return (
        <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger asChild>
                <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('templates.delete.label', names)}
                >
                    <Trash2 />
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {t('templates.delete.title', names)}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {t('templates.delete.description')}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={pending}>
                        {t('common.cancel')}
                    </AlertDialogCancel>
                    <AlertDialogAction
                        variant="destructive"
                        disabled={pending}
                        onClick={(e) => {
                            e.preventDefault();
                            startTransition(async () => {
                                if (
                                    notify(
                                        await guard(() =>
                                            deleteTemplateAction(template.id),
                                        ),
                                    )
                                ) {
                                    setOpen(false);
                                    onDeleted?.();
                                }
                            });
                        }}
                    >
                        {pending && <Spinner />} {t('common.delete')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
