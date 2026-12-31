import type { components } from './api/schema';

/** Shapes generated from packages/openapi/openapi.yaml (`npm run api:types`). */
export type Schemas = components['schemas'];

export type ApiErrorBody = Schemas['ErrorBody'];
export type MetaErrorExplanation = Schemas['MetaErrorExplanation'];
export type User = Schemas['User'];
export type Me = Schemas['Me'];
export type SessionInfo = Schemas['SessionInfo'];
export type Invitation = Schemas['Invitation'];
export type Role = Schemas['Role'];
export type RoleKey = Schemas['RoleKey'];
export type RolesAndPermissions = Schemas['RolesAndPermissions'];
export type Settings = Schemas['Settings'];
export type Appearance = Schemas['Appearance'];
export type SmtpSettings = Schemas['SmtpSettings'];
export type SetupStep = Schemas['SetupStep'];
export type AuditLog = Schemas['AuditLog'];
export type ApiKey = Schemas['ApiKey'];
export type FailedJob = Schemas['FailedJob'];
export type Conversation = Schemas['Conversation'];
export type InboxMessage = Schemas['InboxMessage'];
export type ConversationEvent = Schemas['ConversationEvent'];
export type Template = Schemas['Template'];
export type Contact = Schemas['Contact'];
export type ContactIdentityConflict = Schemas['ContactIdentityConflict'];
export type Note = Schemas['Note'];
export type ConversationNote = Schemas['ConversationNote'];
export type ConversationHandoff = Schemas['ConversationHandoff'];
export type ConversationActivity = Schemas['ConversationActivity'];
export type ConversationAutomationRun = Schemas['ConversationAutomationRun'];
export type AIDraft = Schemas['AIDraft'];
export type ConversationAIMode = Schemas['ConversationAIMode'];

/** Result of a Server Action: either success data or a displayable error. */
export type ActionResult<T = undefined> =
    | { ok: true; data: T; message?: string }
    | {
          ok: false;
          code: string;
          message: string;
          fieldErrors?: Record<string, string>;
          /** A plan limit or a missing feature: where to see plans. */
          upgrade?: { href: string; label: string };
          /** A Meta refusal in plain language (title, what, fix, details). */
          explanation?: MetaErrorExplanation;
          /** The answer that came in between (CONVERSATION_ADVANCED). */
          advanced?: Schemas['ConversationAdvanced'];
      };

// ── Contacts, tags, groups, segments and imports ───────────────────────────
export type Tag = Schemas['Tag'];
export type TagRef = Schemas['TagRef'];
export type ContactGroup = Schemas['Group'];
export type Segment = Schemas['Segment'];
export type SegmentPreview = Schemas['SegmentPreview'];
export type ContactImport = Schemas['ContactImport'];

// ── Channels, templates and campaigns ──────────────────────────────────────
export type WhatsAppAccount = Schemas['WhatsAppAccount'];
export type PhoneNumber = Schemas['PhoneNumber'];
export type MetaConnection = Schemas['MetaConnection'];
export type MetaConnectionTest = Schemas['MetaConnectionTest'];
export type MetaConnectionCheck = Schemas['MetaConnectionCheck'];
export type TechProvider = Schemas['TechProvider'];
export type TechProviderOnboarding = Schemas['TechProviderOnboarding'];
export type TechProviderDisconnect = Schemas['TechProviderDisconnect'];
export type SyncResult = Schemas['SyncResult'];
export type Campaign = Schemas['Campaign'];
export type CampaignStatus = Schemas['CampaignStatus'];
export type CampaignAudience = Schemas['CampaignAudience'];
export type CampaignParams = Schemas['CampaignParams'];
export type CampaignEventItem = Schemas['CampaignEventItem'];
export type CampaignRecipient = Schemas['CampaignRecipient'];
export type Offer = Schemas['Offer'];
export type QuickReply = Schemas['QuickReply'];

// ── Media library ────────────────────────────────────────────────────────────
export type MediaAsset = Schemas['MediaAsset'];
export type MediaAssetDetail = Schemas['MediaAssetDetail'];
export type MediaAssetUse = Schemas['MediaAssetUse'];
export type MediaFolder = Schemas['MediaFolder'];
export type MediaLibrarySummary = Schemas['MediaLibrarySummary'];
export type OfferStatus = Schemas['OfferStatus'];

// ── Automations ────────────────────────────────────────────────────────────
export type Automation = Schemas['Automation'];
export type AutomationTrigger = Schemas['AutomationTrigger'];
export type AutomationTriggerType = Schemas['AutomationTriggerType'];
export type AutomationStep = Schemas['AutomationStep'];
export type AutomationRun = Schemas['AutomationRun'];
export type AutomationRunStep = Schemas['AutomationRunStep'];
