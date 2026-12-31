import type { DeepString } from '../types';
import auth from './auth';
import overview from './overview';
import inbox from './inbox';
import contacts from './contacts';
import automations from './automations';
import common from './common';
import errors from './errors';
import nav from './nav';
import settings from './settings';
import wizard from './wizard';
import topbar from './topbar';
import shortcuts from './shortcuts';
import table from './table';
import contextMenu from './contextMenu';
import params from './params';
import insights from './insights';
import account from './account';
import apiKeys from './api-keys';
import apiDocs from './api-docs';
import audit from './audit';
import failedJobs from './failed-jobs';
import campaigns from './campaigns';
import compare from './compare';
import channels from './channels';
import templates from './templates';
import users from './users';
import webhooks from './webhooks';
import consent from './consent';
import offers from './offers';
import ai from './ai';
import analytics from './analytics';
import platform from './platform';
import plans from './plans';
import billing from './billing';
import search from './search';
import notifications from './notifications';
import admin from './admin';
import cards from './cards';
import codes from './codes';
import ops from './ops';
import company from './company';
import adminHome from './admin-home';
import dashboard from './dashboard';
import priceCheck from './price-check';
import signin from './signin';
import acquisition from './acquisition';
import google from './google';
import library from './library';
import quickReplies from './quick-replies';
import autoReplies from './auto-replies';
import mcp from './mcp';
import assistant from './assistant';
import support from './support';
import feedback from './feedback';
import privacy from './privacy';
import market from './market';
import clickfix from './clickfix';
import departments from './departments';
import approvals from './approvals';
import sla from './sla';
import stores from './stores';
import tickets from './tickets';
import answerReviews from './answer-reviews';
import colleagueQuestions from './colleague-questions';
import routines from './routines';
import teamQuestions from './team-questions';
import referrals from './referrals';
import partners from './partners';
import provider from './provider';
import editor from './editor';
import guide from './guide';
import gates from './gates';
import settingsNav from './settings-nav';
import emoji from './emoji';
import mobileApp from './mobile-app';
import iys from './iys';
import knowledge from './knowledge';

/**
 * The English dictionary defines the shape every language must match.
 * Add a namespace file here and in ../tr, each typed Messages['name'].
 */
export const en = {
    common,
    nav,
    errors,
    settings,
    wizard,
    topbar,
    shortcuts,
    table,
    contextMenu,
    params,
    insights,
    account,
    apiKeys,
    apiDocs,
    audit,
    failedJobs,
    campaigns,
    compare,
    channels,
    templates,
    users,
    webhooks,
    consent,
    offers,
    ai,
    analytics,
    platform,
    plans,
    billing,
    search,
    notifications,
    admin,
    cards,
    codes,
    ops,
    company,
    adminHome,
    dashboard,
    priceCheck,
    signin,
    acquisition,
    google,
    library,
    quickReplies,
    autoReplies,
    mcp,
    assistant,
    support,
    feedback,
    privacy,
    market,
    clickfix,
    departments,
    approvals,
    sla,
    stores,
    tickets,
    answerReviews,
    colleagueQuestions,
    routines,
    teamQuestions,
    referrals,
    partners,
    provider,
    editor,
    guide,
    gates,
    settingsNav,
    emoji,
    mobileApp,
    iys,
    knowledge,
    auth,
    overview,
    inbox,
    contacts,
    automations,
};

export type Messages = DeepString<typeof en>;
