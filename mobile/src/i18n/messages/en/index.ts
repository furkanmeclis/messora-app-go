import type { DeepString } from '../types';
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

/**
 * The English dictionary defines the shape every language must match.
 * Add a namespace file here and in ../tr, each typed Messages['name'].
 */
export const en = {
    common,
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
};

export type Messages = DeepString<typeof en>;
