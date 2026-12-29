/** The map library stays silent when it has no signal, so ask Google's server directly. Any answer will do. */
export async function mapReachable() {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    await fetch('https://maps.googleapis.com/', { method: 'HEAD', signal: ctl.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
