import type { Metadata } from 'next';
import {
    ReferencePage,
    referenceMetadata,
    type PageProps,
} from '@/components/reference';

export default function Page(props: PageProps) {
    return <ReferencePage section="api" {...props} />;
}

export function generateMetadata(props: PageProps): Promise<Metadata> {
    return referenceMetadata('api', props);
}
