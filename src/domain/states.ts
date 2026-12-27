const US = 'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming';
const CANADA = 'AB Alberta|BC British Columbia|MB Manitoba|NB New Brunswick|NL Newfoundland and Labrador|NS Nova Scotia|NT Northwest Territories|NU Nunavut|ON Ontario|PE Prince Edward Island|QC Quebec|SK Saskatchewan|YT Yukon';
const read = (s: string, canada: boolean) => s.split('|').map((x) => [x.slice(0, 2), { name: x.slice(3), canada }] as const);

export const STATE_NAMES: Record<string, { name: string; canada: boolean }> = Object.fromEntries([...read(US, false), ...read(CANADA, true)]);
/** "Wyoming" or "WY" to "WY" */
export const stateCode = (s: string): string | null => (STATE_NAMES[s] ? s : Object.keys(STATE_NAMES).find((k) => STATE_NAMES[k].name.toLowerCase() === s.toLowerCase()) ?? null);
