import { StatusBar } from "expo-status-bar";
import {
  autocomplete,
  isAvailable,
  resolve,
  US_REGION,
  type AddressSuggestion,
  type ResolvedAddress,
} from "expo-native-address-autocomplete";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

const DEBOUNCE_MS = 250;

function Demo() {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<ResolvedAddress | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mapRef = useRef<MapView>(null);
  // The chosen address fills the field; don't search for it again (iOS can
  // re-emit onChangeText when the keyboard dismisses).
  const chosenText = useRef<string | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (query === chosenText.current) return;
    if (query.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    // Ignore results from searches superseded by newer typing or a selection —
    // a slower earlier query can otherwise land late and reopen the list.
    let cancelled = false;
    timer.current = setTimeout(async () => {
      setLoading(true);
      const results = await autocomplete(query, { limit: 5, region: US_REGION });
      if (cancelled) return;
      setSuggestions(results);
      setLoading(false);
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
    };
  }, [query]);

  const onSelect = async (s: AddressSuggestion) => {
    Keyboard.dismiss();
    setSuggestions([]);
    setLoading(false);
    chosenText.current = s.title;
    setQuery(s.title);
    const place = await resolve(s);
    setSelected(place);
    if (place) {
      mapRef.current?.animateToRegion(
        {
          latitude: place.latitude,
          longitude: place.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        },
        500
      );
    }
  };

  const street = selected ? [selected.houseNumber, selected.street].filter(Boolean).join(" ") : "";
  const area = selected
    ? [selected.city, selected.state, selected.postalCode].filter(Boolean).join(", ")
    : "";

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <StatusBar style="dark" />
      <Text style={styles.title}>Delivery address</Text>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>
          {isAvailable ? "Apple Maps · no API key" : "Native module unavailable (iOS only)"}
        </Text>
      </View>

      <View style={styles.searchBox}>
        <TextInput
          style={styles.input}
          placeholder="Start typing an address"
          placeholderTextColor="#8E8E93"
          value={query}
          onChangeText={(t) => {
            if (t === chosenText.current) return;
            chosenText.current = null;
            setQuery(t);
            setSelected(null);
          }}
          autoCorrect={false}
          autoCapitalize="words"
        />
        {loading && <ActivityIndicator />}
      </View>

      {suggestions.length > 0 && (
        <View style={styles.list}>
          {suggestions.map((s, i) => (
            <Pressable
              key={s.id}
              onPress={() => onSelect(s)}
              style={({ pressed }) => [
                styles.row,
                i > 0 && styles.rowDivider,
                pressed && styles.rowPressed,
              ]}
            >
              <Text style={styles.rowTitle}>{s.title}</Text>
              <Text style={styles.rowSubtitle}>{s.subtitle}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {selected && (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>RESOLVED ON DEVICE</Text>
          <Text style={styles.cardStreet}>{street || selected.name}</Text>
          <Text style={styles.cardArea}>{area}</Text>
          <Text style={styles.cardCoords}>
            {selected.latitude.toFixed(6)}, {selected.longitude.toFixed(6)}
          </Text>
        </View>
      )}

      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={{ ...US_REGION, latitudeDelta: 40, longitudeDelta: 60 }}
      >
        {selected && (
          <Marker
            coordinate={{ latitude: selected.latitude, longitude: selected.longitude }}
            title={street || selected.name}
          />
        )}
      </MapView>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Demo />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F2F2F7" },
  title: { fontSize: 32, fontWeight: "700", marginHorizontal: 20, marginTop: 12 },
  badge: {
    alignSelf: "flex-start",
    marginHorizontal: 20,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#E5F6EA",
  },
  badgeText: { color: "#1E7B3A", fontSize: 13, fontWeight: "600" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 16,
    paddingHorizontal: 14,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },
  input: { flex: 1, fontSize: 17, color: "#1C1C1E" },
  list: {
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  row: { paddingHorizontal: 14, paddingVertical: 12 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#D1D1D6" },
  rowPressed: { backgroundColor: "#F2F2F7" },
  rowTitle: { fontSize: 16, fontWeight: "600", color: "#1C1C1E" },
  rowSubtitle: { fontSize: 14, color: "#6C6C70", marginTop: 2 },
  card: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },
  cardLabel: { fontSize: 12, fontWeight: "700", color: "#1E7B3A", letterSpacing: 0.5 },
  cardStreet: { fontSize: 18, fontWeight: "700", color: "#1C1C1E", marginTop: 6 },
  cardArea: { fontSize: 15, color: "#3A3A3C", marginTop: 2 },
  cardCoords: { fontSize: 13, color: "#6C6C70", marginTop: 6, fontVariant: ["tabular-nums"] },
  map: { flex: 1, marginTop: 12 },
});
