import { Linking, Pressable } from 'react-native';
import { Section } from '../../components/checks';
import { Screen } from '../../components/Screen';
import { Txt } from '../../components/ui';
import { useTheme } from '../../theme';

export default function About() {
  return (
    <Screen title="Data sources and privacy">
      <Section title="Where the data comes from">
        <Source name="Map: Google Maps" url="https://maps.google.com/help/terms_maps/" />
        <Source name="Routes and places: © OpenStreetMap contributors" url="https://www.openstreetmap.org/copyright" />
        <Source name="Routes: Valhalla, hosted by FOSSGIS" url="https://valhalla.openstreetmap.de" />
        <Source name="Weather and city search: Open-Meteo (CC BY 4.0), with NOAA NBM and RRFS models in the US" url="https://open-meteo.com" />
        <Source name="Official alerts: US National Weather Service" url="https://www.weather.gov" />
        <Source name="Radar: NOAA NEXRAD, from the Iowa Environmental Mesonet" url="https://mesonet.agron.iastate.edu" />
        <Source name="With your own Google key, traffic and place details: Google Maps" url="https://maps.google.com/help/terms_maps/" />
        <Source name="Town names: GeoNames (CC BY 4.0)" url="https://www.geonames.org" />
        <Source name="Average fuel prices: US Energy Information Administration" url="https://www.eia.gov" />
      </Section>
      <Section title="Privacy">
        <Txt>The places and times you search are sent to these services. The app has no account. Your location is used only when you tap Potty Break, the location button in Explore, or Use my location. Only Use my location keeps it, as the start of that trip, which is sent to the services above and included if you share the trip. Checking how long a stop adds sends that stop to the route service, not where you are.</Txt>
      </Section>
    </Screen>
  );
}

function Source({ name, url }: { name: string; url: string }) {
  const t = useTheme();
  return <Pressable accessibilityRole="link" onPress={() => Linking.openURL(url).catch(() => {})} style={{ minHeight: 44, justifyContent: 'center' }}><Txt color={t.act} weight={600}>{name}</Txt></Pressable>;
}
