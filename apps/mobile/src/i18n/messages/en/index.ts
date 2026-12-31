import type { DeepString } from '../types';
import app from './app';
import widgets from './widgets';
import auth from './auth';
import common from './common';
import contacts from './contacts';
import errors from './errors';
import inbox from './inbox';
import nav from './nav';
import notifications from './notifications';
import search from './search';
import settings from './settings';
import states from './states';
import welcome from './welcome';
import workspace from './workspace';
import gates from './gates';
import dashboard from './dashboard';
import campaigns from './campaigns';
import compare from './compare';
import params from './params';
import templates from './templates';
import automations from './automations';
import offers from './offers';
import library from './library';
import support from './support';
import feedback from './feedback';
import assistant from './assistant';
import agents from './agents';
import team from './team';
import aiApps from './aiApps';
import channels from './channels';
import audit from './audit';
import market from './market';
import ui from './ui';
import links from './links';
import tickets from './tickets';
import questions from './questions';
import answerReviews from './answer-reviews';
import colleagueQuestions from './colleague-questions';
import routines from './routines';
import teamQuestions from './team-questions';
import departments from './departments';

/**
 * The English dictionary defines the shape every language must match.
 * Add a namespace file here and in ../tr, each typed Messages['name'].
 */
export const en = {
    common,
    app,
    widgets,
    nav,
    states,
    workspace,
    welcome,
    settings,
    errors,
    auth,
    inbox,
    contacts,
    notifications,
    search,
    gates,
    dashboard,
    campaigns,
    compare,
    params,
    templates,
    automations,
    offers,
    library,
    support,
    feedback,
    assistant,
    agents,
    team,
    aiApps,
    channels,
    audit,
    market,
    ui,
    links,
    departments,
    tickets,
    questions,
    answerReviews,
    colleagueQuestions,
    routines,
    teamQuestions,
};

export type Messages = DeepString<typeof en>;
