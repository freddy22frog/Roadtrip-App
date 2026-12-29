/** Google's map in night colors, to match the night theme */
export const NIGHT_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#1b2a34' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9fb0b6' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#15212a' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#54707a' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1c332c' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#34495a' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#4a6478' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#c3ced2' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0e1a26' }] },
];
