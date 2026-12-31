'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { forgetAction, saveMemoryAction, setPersonalAction } from './actions';

/** What Ora remembers of the member, and whether it greets them. */
export function PersonalClient({
    personal,
}: {
    personal: Schemas['AssistantPersonal'];
}) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const [busy, start] = useTransition();
    const [editing, setEditing] = useState<{ id: string; text: string } | null>(
        null,
    );
    const [text, setText] = useState('');
    const act = (fn: () => Promise<boolean>) =>
        start(async () => {
            if (await fn()) router.refresh();
        });
    const set = (input: Schemas['AssistantPersonalInput']) =>
        act(async () => notify(await setPersonalAction(input)));
    return (
        <div className="grid max-w-3xl gap-6">
            <Card>
                <CardHeader>
                    <CardTitle>{t('routines.personal.memoryTitle')}</CardTitle>
                    <CardDescription>
                        {t('routines.personal.memoryHint')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4">
                    <div className="flex items-center justify-between gap-4">
                        <Label htmlFor="ora-memory">
                            {t('routines.personal.memoryLabel')}
                        </Label>
                        <Switch
                            id="ora-memory"
                            checked={personal.memory}
                            disabled={busy}
                            onCheckedChange={(memory) => set({ memory })}
                        />
                    </div>
                    {!personal.memory && personal.memories.length > 0 && (
                        <p className="text-sm text-muted-foreground">
                            {t('routines.personal.memoryOff')}
                        </p>
                    )}
                    {personal.memories.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('routines.personal.empty')}
                        </p>
                    ) : (
                        <ul
                            className="divide-y rounded-xl border"
                            data-testid="memories"
                        >
                            {personal.memories.map((m) => (
                                <li key={m.id} className="p-3">
                                    {editing?.id === m.id ? (
                                        <form
                                            className="flex flex-wrap gap-2"
                                            onSubmit={(e) => {
                                                e.preventDefault();
                                                act(async () => {
                                                    const ok = notify(
                                                        await saveMemoryAction(
                                                            m.id,
                                                            editing.text,
                                                        ),
                                                    );
                                                    if (ok) setEditing(null);
                                                    return ok;
                                                });
                                            }}
                                        >
                                            <Input
                                                autoFocus
                                                required
                                                maxLength={300}
                                                className="min-w-48 flex-1"
                                                aria-label={t(
                                                    'routines.personal.edit',
                                                )}
                                                value={editing.text}
                                                onChange={(e) =>
                                                    setEditing({
                                                        id: m.id,
                                                        text: e.target.value,
                                                    })
                                                }
                                            />
                                            <Button
                                                type="submit"
                                                size="sm"
                                                disabled={busy}
                                            >
                                                {t('routines.save')}
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setEditing(null)}
                                            >
                                                {t('common.cancel')}
                                            </Button>
                                        </form>
                                    ) : (
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="min-w-0 flex-1 text-sm break-words">
                                                {m.text}
                                            </span>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                disabled={busy}
                                                aria-label={`${t('routines.personal.edit')}: ${m.text}`}
                                                onClick={() =>
                                                    setEditing({
                                                        id: m.id,
                                                        text: m.text,
                                                    })
                                                }
                                            >
                                                {t('routines.personal.edit')}
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="text-destructive"
                                                disabled={busy}
                                                aria-label={`${t('routines.personal.remove')}: ${m.text}`}
                                                onClick={() =>
                                                    act(async () =>
                                                        notify(
                                                            await forgetAction(
                                                                m.id,
                                                            ),
                                                        ),
                                                    )
                                                }
                                            >
                                                {t('routines.personal.remove')}
                                            </Button>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                    {personal.memory && (
                        <form
                            className="flex flex-wrap gap-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                act(async () => {
                                    const ok = notify(
                                        await saveMemoryAction(null, text),
                                    );
                                    if (ok)
                                        setText((now) =>
                                            now === text ? '' : now,
                                        );
                                    return ok;
                                });
                            }}
                        >
                            <Input
                                required
                                maxLength={300}
                                className="min-w-48 flex-1"
                                aria-label={t('routines.personal.add')}
                                placeholder={t('routines.personal.placeholder')}
                                value={text}
                                onChange={(e) => setText(e.target.value)}
                            />
                            <Button
                                type="submit"
                                variant="outline"
                                disabled={busy}
                            >
                                {t('routines.personal.add')}
                            </Button>
                        </form>
                    )}
                    {personal.memories.length > 1 && (
                        <Button
                            variant="outline"
                            className="justify-self-start text-destructive"
                            disabled={busy}
                            onClick={async () => {
                                if (
                                    await ask({
                                        title: t(
                                            'routines.personal.removeAllTitle',
                                        ),
                                        description: t(
                                            'routines.personal.removeAllBody',
                                        ),
                                        confirmLabel: t(
                                            'routines.personal.removeAll',
                                        ),
                                        destructive: true,
                                    })
                                )
                                    act(async () =>
                                        notify(await forgetAction(null)),
                                    );
                            }}
                        >
                            {t('routines.personal.removeAll')}
                        </Button>
                    )}
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>
                        {t('routines.personal.greetingTitle')}
                    </CardTitle>
                    <CardDescription>
                        {t('routines.personal.greetingHint')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between gap-4">
                    <Label htmlFor="ora-greeting">
                        {t('routines.personal.greetingLabel')}
                    </Label>
                    <Switch
                        id="ora-greeting"
                        checked={personal.greeting}
                        disabled={busy}
                        onCheckedChange={(greeting) => set({ greeting })}
                    />
                </CardContent>
            </Card>
        </div>
    );
}
