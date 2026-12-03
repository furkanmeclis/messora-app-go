'use client';

import { useState, useTransition } from 'react';
import { Rocket } from 'lucide-react';
import { toast } from 'sonner';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { publishTagsAction } from '../../../google-actions';
import { ChangeList } from './tags-client';

/**
 * Publishing changes the live website: the admin sees the exact changes and
 * types the container's id. The API refuses when the draft has changed
 * since.
 */
export function PublishDialog({
    data,
    onClose,
}: {
    data: Schemas['PlatformGoogleTags'];
    onClose: () => void;
}) {
    const t = useT();
    const id = data.container.public_id;
    const [confirm, setConfirm] = useState('');
    const [name, setName] = useState('');
    const [notes, setNotes] = useState('');
    const [pending, start] = useTransition();
    const ready = confirm.trim().toUpperCase() === id.toUpperCase();
    return (
        <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{t('google.tags.publish.title')}</DialogTitle>
                    <DialogDescription>
                        {t('google.tags.publish.description')}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!ready) return;
                        start(async () => {
                            const r = await publishTagsAction({
                                workspace_id: data.workspace_id,
                                confirm: confirm.trim(),
                                changes_hash: data.changes_hash,
                                name: name.trim() || undefined,
                                notes: notes.trim() || undefined,
                            });
                            if (notify(r))
                                toast.success(
                                    t('google.tags.publish.published', {
                                        version: r.data.version_id,
                                    }),
                                );
                            // Also after a refusal: the page shows what
                            // Tag Manager has now.
                            onClose();
                        });
                    }}
                >
                    <ChangeList changes={data.changes} />
                    <div className="grid gap-1.5">
                        <Label htmlFor="version-name">
                            {t('google.tags.publish.name')}
                        </Label>
                        <Input
                            id="version-name"
                            value={name}
                            maxLength={200}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="version-notes">
                            {t('google.tags.publish.notes')}
                        </Label>
                        <Textarea
                            id="version-notes"
                            value={notes}
                            maxLength={2000}
                            rows={2}
                            onChange={(e) => setNotes(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="publish-confirm">
                            {t('google.tags.publish.confirm', { id })}
                        </Label>
                        <Input
                            id="publish-confirm"
                            value={confirm}
                            autoComplete="off"
                            spellCheck={false}
                            className="font-mono"
                            onChange={(e) => setConfirm(e.target.value)}
                            data-testid="publish-confirm"
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={pending}
                            onClick={onClose}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            disabled={!ready || pending}
                            data-testid="publish-submit"
                        >
                            <Rocket aria-hidden />
                            {t('google.tags.publish.submit')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
