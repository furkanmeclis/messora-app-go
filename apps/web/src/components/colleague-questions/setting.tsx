'use client';

import { useState, useTransition } from 'react';
import { notify } from '@/components/notify';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import { takeColleagueQuestionsAction } from './actions';

/** Account → Notifications: whether colleagues may ask through Ora. */
export function ColleagueQuestionsSetting({ takes }: { takes: boolean }) {
    const t = useT();
    const [on, setOn] = useState(takes);
    const [busy, start] = useTransition();
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('colleagueQuestions.setting.title')}</CardTitle>
                <CardDescription>
                    {t('colleagueQuestions.setting.hint')}
                </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-4">
                <Label htmlFor="colleague-questions-on">
                    {t('colleagueQuestions.setting.label')}
                </Label>
                <Switch
                    id="colleague-questions-on"
                    checked={on}
                    disabled={busy}
                    onCheckedChange={(v) =>
                        start(async () => {
                            const r = await takeColleagueQuestionsAction(v);
                            if (notify(r)) setOn(r.data.takes_questions);
                        })
                    }
                />
            </CardContent>
        </Card>
    );
}
