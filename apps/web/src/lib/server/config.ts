import 'server-only';

// The loader lives in config-core.ts so the edge proxy (proxy.ts), which
// is not a React server module, can read the same settings.
export { serverConfig, type ServerConfig } from './config-core';
