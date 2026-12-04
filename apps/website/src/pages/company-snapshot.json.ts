// The company details this build was rendered with (read by server/live-pages.mjs).
import { companyData } from '../lib/company';
export const GET = () => new Response(JSON.stringify(companyData), { headers: { 'Content-Type': 'application/json' } });
