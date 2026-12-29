// The browser preview draws a map that isn't Google's, where Google's content may not be shown. So it
// only accepts made-up keys, which the browser checks use against made-up answers.
export type { KeyName } from './keys';

export const getKey = async (k: string) => {
  const v = globalThis.localStorage?.getItem(`key.${k}`);
  return v?.startsWith('test-') ? v : null;
};
export const setKey = async (k: string, v: string) => {
  if (v) globalThis.localStorage?.setItem(`key.${k}`, v);
  else globalThis.localStorage?.removeItem(`key.${k}`);
};
