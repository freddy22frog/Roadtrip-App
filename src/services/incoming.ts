/**
 * Files waiting to be previewed. The router decodes its parameters twice, which breaks
 * addresses with encoded characters, so only a ticket number goes through it.
 */
const waiting = new Map<string, string>();

export function fileRoute(uri: string): `/shared?file=${string}` {
  const ticket = `${Date.now()}${waiting.size}`;
  waiting.set(ticket, uri);
  return `/shared?file=${ticket}`;
}
export const waitingFile = (ticket?: string): string | undefined => (ticket ? waiting.get(ticket) : undefined);
