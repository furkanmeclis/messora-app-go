import { Redirect } from 'expo-router';

import { useWorkspaces } from '@/workspace/workspaces';

export default function Index() {
    const { active } = useWorkspaces();
    return <Redirect href={active ? '/inbox' : '/welcome'} />;
}
