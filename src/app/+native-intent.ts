import { sharedUri } from '../services/files';
import { fileRoute } from '../services/incoming';

/** Sends a trip file opened from another app to the preview. Everything else opens as usual. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (path.startsWith('content:')) return fileRoute(path);
    if (!path.includes('expo-sharing')) return path;
    const uri = sharedUri();
    return uri ? fileRoute(uri) : '/shared';
  } catch {
    return '/shared';
  }
}
