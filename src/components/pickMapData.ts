import type { LngLat } from '../domain/types';
import type { Theme } from '../theme';

export type PickMapProps = { theme: Theme; center: LngLat; zoom: number; onMove: (center: LngLat, zoom: number) => void };
