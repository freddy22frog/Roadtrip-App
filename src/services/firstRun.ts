import { load, save } from './store';

const KEY = 'onboarding';

export const finishFirstRun = () => save(KEY, { done: true });

/** True only on a fresh install. Anyone with something saved already has used the app. */
export async function needsFirstRun(): Promise<boolean> {
  if (await load(KEY)) return false;
  const [trips, vehicles, current, explore] = await Promise.all([
    load<unknown[]>('trips'), load<unknown[]>('vehicles'), load<{ plan?: { from?: unknown } }>('current'), load('explore'),
  ]);
  if (!(trips?.length || vehicles?.length || current?.plan?.from || explore)) return true;
  await finishFirstRun();
  return false;
}
