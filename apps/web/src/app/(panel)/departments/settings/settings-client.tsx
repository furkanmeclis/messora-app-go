'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { Row, Section } from '../../settings/section';
import { saveDepartmentSettingsAction, setDefaultAction } from '../actions';

type Visibility = Schemas['DepartmentTransferVisibility'];
const VISIBILITY: Visibility[] = ['nobody', 'transferrer', 'old_department'];

/** The company-wide settings of Departments mode. */
export function CompanySettings({
    settings,
    departments,
}: {
    settings: Schemas['DepartmentSettings'];
    departments: Schemas['Department'][];
}) {
    const t = useT();
    const [server, setServer] = useState(settings);
    const [visibility, setVisibility] = useState(settings.transfer_visibility);
    const [def, setDef] = useState(settings.default_department_id ?? '');
    const [saving, start] = useTransition();
    const dirty =
        visibility !== server.transfer_visibility ||
        def !== (server.default_department_id ?? '');
    const save = () =>
        start(async () => {
            if (def && def !== server.default_department_id) {
                const d = await setDefaultAction(def);
                if (!d.ok) {
                    notify(d);
                    return;
                }
            }
            const r = await saveDepartmentSettingsAction({
                transfer_visibility: visibility,
            });
            if (notify(r)) setServer(r.data);
        });
    return (
        <div className="max-w-3xl space-y-6">
            <Section
                title={t('departments.settingsTitle')}
                dirty={dirty}
                saving={saving}
                onSave={save}
                onReset={() => {
                    setVisibility(server.transfer_visibility);
                    setDef(server.default_department_id ?? '');
                }}
            >
                <Row
                    label={t('departments.defaultDepartment')}
                    hint={t('departments.defaultHint')}
                    htmlFor="default-department"
                >
                    <Select value={def} onValueChange={setDef}>
                        <SelectTrigger
                            id="default-department"
                            className="w-full sm:w-80"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {departments.map((d) => (
                                <SelectItem key={d.id} value={d.id}>
                                    {d.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Row>
                <Row label={t('departments.transferVisibility')}>
                    <RadioCards
                        value={visibility}
                        aria-label={t('departments.transferVisibility')}
                        onValueChange={(v) => setVisibility(v as Visibility)}
                    >
                        {VISIBILITY.map((v) => (
                            <RadioCard key={v} value={v}>
                                {t(`departments.visibility.${v}`)}
                            </RadioCard>
                        ))}
                    </RadioCards>
                </Row>
            </Section>
            <Section
                title={t('departments.setupTitle')}
                description={t(
                    server.setup_completed_at
                        ? 'departments.setupDone'
                        : 'departments.setupHint',
                )}
            >
                <Button variant="outline" asChild>
                    <Link href="/departments/setup">
                        {t('departments.openSetup')}
                    </Link>
                </Button>
            </Section>
        </div>
    );
}
