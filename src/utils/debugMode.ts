/** True while developing, and with `?debug=1` in the address. Nobody else sees or loads the debug tools. */
export const isDebugMode = import.meta.env.DEV || new URLSearchParams(window.location.search).get('debug') === '1';
