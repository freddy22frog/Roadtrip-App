/** Says in one line what the Fuel list is limited to, so hidden filters are never a surprise. */
export function filterText(f: { ev: boolean; grade: string; truckStops: boolean; onlyStars: boolean; large: boolean; leftMi: number | null }): string {
  const parts = f.ev ? ['Fast chargers'] : [f.grade, f.truckStops ? 'truck stops only' : '', f.onlyStars ? 'favorites only' : '', f.large ? 'large vehicle' : ''];
  if (f.leftMi !== null) parts.push(`${Math.round(f.leftMi)} miles ${f.ev ? 'of charge' : 'of fuel'} left`);
  return parts.filter(Boolean).join(', ');
}
