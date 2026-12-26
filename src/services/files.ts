import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { MAX_FILE_CHARS } from '../domain/share';

const TYPE = 'application/json';

/** Opens Android's share menu with one file. It can't tell us whether anything was sent. */
export async function sendFile(name: string, text: string, title: string): Promise<void> {
  const f = new File(Paths.cache, name);
  f.create({ overwrite: true });
  await f.write(text);
  await Sharing.shareAsync(f.uri, { mimeType: TYPE, dialogTitle: title });
}

/** Saves to a folder you pick. False when you back out. */
export async function saveFile(name: string, text: string): Promise<boolean> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (e instanceof Error && /cancell?ed/i.test(e.message)) return false;
    throw e;
  }
  await folder.createFile(name, TYPE).write(text);
  return true;
}

/** Null when you back out. */
export async function pickFile(): Promise<string | null> {
  // Any type: some apps save the file without saying what it is
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  return r.canceled ? null : r.assets[0].uri;
}

/** Reads a file you picked, tapped or shared to the app. Null when it's too big to be a trip. */
export async function readFile(uri: string): Promise<string | null> {
  const f = new File(uri);
  const mine = uri.startsWith(Paths.cache.uri);
  if (!mine && !uri.startsWith('content:')) throw new Error('Not a file this app can open');
  try {
    return (f.size ?? 0) > MAX_FILE_CHARS ? null : await f.text();
  } finally {
    // The picker leaves a copy behind
    if (mine) try { f.delete(); } catch {}
  }
}

/** The file another app just shared to this one, if any. */
export function sharedUri(): string | null {
  const p = Sharing.getSharedPayloads().find((x) => x.value.startsWith('content:'));
  Sharing.clearSharedPayloads();
  return p?.value ?? null;
}
