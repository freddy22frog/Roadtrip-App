export type LngLat = [lng: number, lat: number];

/** 0 low, 1 caution, 2 high, 3 severe. null means there isn't enough forecast data to say. */
export type Level = 0 | 1 | 2 | 3;
export type RiskLevel = Level | null;

export type Place = {
  name: string;
  region: string;
  lat: number;
  lng: number;
  timeZone: string;
  /** For an address or a named place: its town, and the second line shown under its name */
  city?: string;
  detail?: string;
  /** For a place Google found: its ID, which may be kept, and when its position was looked up */
  google?: { id: string; at: number };
};

export type RoadStretch = { name: string; fromMi: number; toMi: number };

export type Route = {
  id: string;
  /** For example "Via I-25 and I-80" */
  name: string;
  coords: LngLat[];
  /** Miles from the start at each coordinate */
  mi: number[];
  /** Normal driving seconds from the start at each coordinate */
  sec: number[];
  miles: number;
  seconds: number;
  roads: RoadStretch[];
  /** Miles from the start to each stop, in order */
  stopMi: number[];
};

export type Stop = {
  id: string; place: Place; minutes: number;
  /** Set on the points that pull the route onto a scenic byway, with the byway's id */
  detour?: string;
  /** Set on a break planned for kids, which a new plan replaces */
  kids?: boolean;
};

export type OfficialAlert = {
  id: string;
  event: string;
  level: Exclude<Level, 0>;
  start: number;
  end: number;
  headline: string;
  instruction: string;
  /** The counties or zones it covers, as the Weather Service words them */
  area?: string;
};

/** Hourly forecast for one point. Arrays line up with `time` (unix seconds). */
export type Forecast = {
  timeZone: string;
  time: number[];
  temp: (number | null)[];
  soil: (number | null)[];
  rain: (number | null)[];
  snow: (number | null)[];
  precip: (number | null)[];
  code: (number | null)[];
  vis: (number | null)[];
  gust: (number | null)[];
  cape: (number | null)[];
  /** Height in feet above sea level where air freezes, and the ground's height here. Older saved forecasts lack them. */
  freeze?: (number | null)[];
  elev?: number;
};

/** Conditions at one place and moment. Temperatures F, amounts in/hour, visibility miles, wind mph. */
export type Conditions = {
  temp: number | null;
  rain: number | null;
  snow: number | null;
  vis: number | null;
  gust: number | null;
  storm: 'none' | 'possible' | 'forecast';
  hail: boolean;
  ice: boolean;
  /** True when any reading the risk rules need is missing */
  incomplete: boolean;
};

export type HazardKind = 'hail' | 'storm' | 'fog' | 'wind' | 'ice' | 'snow' | 'rain' | 'heat' | 'alert';
export type Hazard = { level: Exclude<Level, 0>; label: string; kind: HazardKind };
export type Risk = { level: RiskLevel; headline: string; hazards: Hazard[] };

/** A short piece of the route, scored at the time you'd be there. */
export type Piece = {
  fromMi: number;
  toMi: number;
  midMi: number;
  at: LngLat;
  eta: number;
  timeZone: string;
  conditions: Conditions;
  risk: Risk;
  /** Official alerts in effect when you'd be here. null means they weren't checked. */
  alerts: OfficialAlert[] | null;
};

export type Segment = {
  fromMi: number;
  toMi: number;
  level: RiskLevel;
  headline: string;
  pieces: Piece[];
};

export type Timeline = {
  depart: number;
  arrive: number;
  driveSec: number;
  weatherSec: number;
  /** null means traffic hasn't been checked. It is never treated as zero. */
  trafficSec: number | null;
  stopSec: number;
  /** When you'd reach each stop */
  stopEta: number[];
  /** Matching miles and times, including the wait at each stop */
  clockMi: number[];
  clockAt: number[];
  pieces: Piece[];
  /** Miles with no usable forecast */
  unknownMi: number;
};
