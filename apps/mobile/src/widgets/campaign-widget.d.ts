// Metro picks campaign-widget.ios.tsx or campaign-widget.android.tsx; this
// tells TypeScript what both export.
import type { Widget } from 'expo-widgets';

import type { CampaignProps } from './types';

declare const MessoraCampaign: Widget<CampaignProps>;
export default MessoraCampaign;
