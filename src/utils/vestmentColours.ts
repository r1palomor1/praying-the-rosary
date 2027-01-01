import type { Season, Vestment } from './churchYear';

/** The colours of the vestments, light enough to be read on the dark pages of the app. */
export const VESTMENT_HEX: Readonly<Record<Vestment, string>> = {
    white: '#F1F5F9', green: '#3DBB88', violet: '#A78BFA', red: '#F0716F', rose: '#F4A6C8',
};

/** One colour for each season. The Triduum has two, and red is the one that is seen in so small a piece. */
export const SEASON_COLOUR: Readonly<Record<Season, Vestment>> = { advent: 'violet', christmas: 'white', ordinary: 'green', lent: 'violet', triduum: 'red', easter: 'white' };
