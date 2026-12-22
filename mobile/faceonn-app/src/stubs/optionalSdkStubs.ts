// No-op stubs for optional third-party Jitsi SDK peer integrations not used by Faceonn
export class Identify {
  set() {
    return this;
  }
}

export const Types = {};

export function init() {
  return { promise: Promise.resolve() };
}

export function track() {}
export function identify() {}
export function setDeviceId() {}
export function setUserId() {}

export const GiphySDK = {
  configure: () => {},
};

export const GiphyMediaType = { Gif: 'gif' };
export const GiphyRating = { G: 'g', PG: 'pg', PG13: 'pg-13', R: 'r' };
export const GiphyContent = {
  trending: () => ({}),
  search: () => ({}),
};
export const GiphyGridView = () => null;
export const GiphyMediaView = () => null;

export const GoogleSignin = {
  configure: () => {},
  hasPlayServices: async () => false,
  signIn: async () => {
    throw new Error('Google Sign-In is not enabled in this Faceonn build.');
  },
};
