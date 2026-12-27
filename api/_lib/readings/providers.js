import { evangelizo } from './evangelizo.js';
import { usccbFeed } from './usccb.js';
import { vaticanNews } from './vatican.js';

/** In the order in which they are asked. */
export const providers = [usccbFeed, evangelizo, vaticanNews];
