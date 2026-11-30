// Build-time origin injected by scripts/build-extension.mjs; localhost keeps unit tests working.
declare const __TORI_ORIGIN__: string;
export const toriOrigin = typeof __TORI_ORIGIN__ === "string" ? __TORI_ORIGIN__ : "http://127.0.0.1:3000";
