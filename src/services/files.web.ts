// Browser preview only
export async function sendFile(name: string, text: string, _title: string): Promise<void> {
  localStorage.setItem('sent', JSON.stringify({ name, text }));
}
export async function saveFile(name: string, text: string): Promise<boolean> {
  await sendFile(name, text, '');
  return true;
}
export const pickFile = async (): Promise<string | null> => 'sent';
export const readFile = async (_uri: string): Promise<string | null> => JSON.parse(localStorage.getItem('sent') ?? '{"text":""}').text;
export const sharedUri = (): string | null => null;
