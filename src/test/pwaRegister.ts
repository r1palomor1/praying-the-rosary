/** Stands in for `virtual:pwa-register/react`, which exists only when the app itself is built. */
export const useRegisterSW = () => ({ needRefresh: [false] as const, updateServiceWorker: async () => {} });
