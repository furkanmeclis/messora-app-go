'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { Section } from '../section';
import { saveAIEditorsAction } from './actions';

type Editor = Schemas['AISettingsEditor'];

const chosen = (rows: Editor[]) =>
    rows.filter((e) => e.editor && !e.owner).map((e) => e.user_id);

/** Who may change the AI settings: the owner always, others by choice. */
export function AISettingsEditors({
    editors,
    canChoose,
}: {
    editors: Editor[];
    canChoose: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const [ids, setIds] = useState(() => chosen(editors));
    const [saving, start] = useTransition();
    const saved = chosen(editors);
    const dirty = [...ids].sort().join() !== [...saved].sort().join();
    return (
        <Section
            title={t('ai.settings.editors.title')}
            description={t('ai.settings.editors.description')}
            dirty={dirty}
            saving={saving}
            readOnly={!canChoose}
            onSave={() =>
                start(async () => {
                    if (notify(await saveAIEditorsAction(ids)))
                        router.refresh();
                })
            }
            onReset={() => setIds(saved)}
        >
            <ul className="divide-y" data-testid="ai-settings-editors">
                {editors.map((e) => (
                    <li key={e.user_id}>
                        <label className="flex items-center gap-3 py-2.5">
                            <Checkbox
                                checked={e.owner || ids.includes(e.user_id)}
                                disabled={e.owner || !canChoose}
                                aria-label={e.name}
                                onCheckedChange={(on) =>
                                    setIds(
                                        on
                                            ? [...ids, e.user_id]
                                            : ids.filter(
                                                  (x) => x !== e.user_id,
                                              ),
                                    )
                                }
                            />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">
                                    {e.name}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                    {e.email}
                                </span>
                            </span>
                            {e.owner && (
                                <Badge variant="outline">
                                    {t('ai.settings.editors.owner')}
                                </Badge>
                            )}
                        </label>
                    </li>
                ))}
            </ul>
        </Section>
    );
}
