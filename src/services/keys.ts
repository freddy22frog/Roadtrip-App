import * as SecureStore from 'expo-secure-store';

export type KeyName = 'tomtom' | 'here' | 'google' | 'eia';

/** Keys live in Android's encrypted storage on this phone and are only sent to their own service. */
export const getKey = async (k: KeyName) => {
  try {
    return (await SecureStore.getItemAsync(`key.${k}`)) || null;
  } catch {
    return null;
  }
};
export const setKey = (k: KeyName, v: string) =>
  v ? SecureStore.setItemAsync(`key.${k}`, v) : SecureStore.deleteItemAsync(`key.${k}`);
