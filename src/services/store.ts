import Storage from 'expo-sqlite/kv-store';

/** On-device storage for trips, vehicles and settings. Keys and passwords never go here. */
export async function load<T>(key: string): Promise<T | null> {
  try {
    const s = await Storage.getItemAsync(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}
export const save = (key: string, value: unknown): Promise<void> => Storage.setItemAsync(key, JSON.stringify(value));
export async function remove(key: string): Promise<void> { await Storage.removeItemAsync(key); }
