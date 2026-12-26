// Browser preview only
export const load = async <T>(key: string): Promise<T | null> => JSON.parse(localStorage.getItem(key) ?? 'null');
export const save = async (key: string, value: unknown): Promise<void> => localStorage.setItem(key, JSON.stringify(value));
export const remove = async (key: string): Promise<void> => localStorage.removeItem(key);
