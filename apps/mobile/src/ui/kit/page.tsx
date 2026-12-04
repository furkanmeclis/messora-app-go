import { createContext, useContext } from 'react';

/**
 * What stands behind a part of the page: the plain page, the grouped grey
 * of a `Form` (`ScrollBody grouped`) or a white box. Boxes and chips pick a
 * fill or an outline that shows on it.
 */
export type Backdrop = 'plain' | 'grouped' | 'box';

const BackdropContext = createContext<Backdrop>('plain');

export const BackdropProvider = BackdropContext.Provider;
export const useBackdrop = () => useContext(BackdropContext);
