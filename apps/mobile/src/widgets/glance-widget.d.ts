// Metro picks glance-widget.ios.tsx (or the Android stub, null); this tells
// TypeScript what both export.
import type { Widget } from 'expo-widgets';

import type { GlanceProps } from './types';

declare const MessoraGlance: Widget<GlanceProps> | null;
export default MessoraGlance;
