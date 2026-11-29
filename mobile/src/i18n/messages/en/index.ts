import type { DeepString } from '../types';
import common from './common';
import nav from './nav';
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
};

export type Messages = DeepString<typeof en>;
