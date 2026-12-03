# expo-native-address-autocomplete

Free, key-less address autocomplete for **Expo / React Native**, powered by **Apple Maps (MapKit)** on iOS.

Your users' phones already ship with a maps engine. This module taps into it for type-ahead address suggestions and exact coordinates, with **no API key and no per-request bill**. Keep Google Places or Radar as a fallback for the rare miss instead of paying for every keystroke.

<p align="center">
  <img src="docs/screenshots/01-suggestions.png" width="260" alt="Typing an address shows Apple Maps suggestions" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/02-resolved.png" width="260" alt="Selecting a suggestion resolves exact coordinates on device" />
</p>

---

## Why

Most restaurant and delivery apps pay a maps vendor (Google Places, Radar, Mapbox and others) mainly for **delivery address autocomplete**. Those APIs bill per request or carry annual minimums, and costs climb quickly once an app serves hundreds of locations.

On mobile you often don't need them for the common case:

| | Paid autocomplete API | This module (iOS) |
| --- | --- | --- |
| API key | Required | **None** |
| Cost | Per request / annual minimum | **Free** (runs through the OS) |
| House-number precision (US) | Varies by vendor | Yes (Apple Maps) |
| Coordinates on select | Often a second paid call | Yes, on device |
| Network calls from your app | Every keystroke | None; the OS handles it |

The pattern this repo encourages: **native first, paid fallback second.**

## How it works

Two steps, both on device:

1. **Suggest.** `autocomplete(query)` drives [`MKLocalSearchCompleter`](https://developer.apple.com/documentation/mapkit/mklocalsearchcompleter) and returns lightweight suggestions (`title` + `subtitle`). Suggestions don't carry coordinates yet.
2. **Resolve.** When the user taps one, `resolve(suggestion)` runs [`MKLocalSearch`](https://developer.apple.com/documentation/mapkit/mklocalsearch) on that exact completion and returns **latitude/longitude plus structured address parts** (house number, street, city, state, ZIP, country).

Because you get exact coordinates and components on the device, **your server never has to geocode**.

```
 user types ──▶ autocomplete() ──▶ MKLocalSearchCompleter ──▶ [suggestions]
 user taps  ──▶ resolve()      ──▶ MKLocalSearch           ──▶ { lat, lng, street, city, … }
```

## Requirements

- Expo SDK 50+ with a **development build** or prebuild (`npx expo run:ios`, EAS Build). It contains native code, so it **does not run in Expo Go**.
- iOS 15.1+.
- Android, web and Expo Go: the module isn't present. `isAvailable` is `false`, `autocomplete()` returns `[]` and `resolve()` returns `null`, so your fallback path takes over (see [Android & fallback](#android--fallback)).

## Install

```sh
npx expo install expo-native-address-autocomplete
npx expo prebuild   # or: npx expo run:ios / eas build
```

> Until this is published to npm, install from GitHub:
> `npm install github:Danstett/expo-native-address-autocomplete`

No config plugin, Info.plist keys or location permission are needed. `MKLocalSearchCompleter` doesn't require the user's location.

## Usage

```tsx
import {
  autocomplete,
  resolve,
  US_REGION,
  type AddressSuggestion,
} from "expo-native-address-autocomplete";

// 1. As the user types (debounce ~250 ms)
const suggestions = await autocomplete("350 5th Ave, New York, NY", {
  limit: 3,
  region: US_REGION, // bias toward your service area
});
// → [
//     { id: "0|350 5th Ave|New York, NY, United States",
//       title: "350 5th Ave", subtitle: "New York, NY, United States" },
//     { id: "1|…", title: "350 5th Ave", subtitle: "Brooklyn, NY, United States" },
//     { id: "2|…", title: "350 S Fifth Ave", subtitle: "Mount Vernon, NY, United States" },
//   ]

// 2. When they tap one
const place = await resolve(suggestions[0]);
// → {
//     latitude: 40.7482378, longitude: -73.9850579,
//     name: "350 5th Ave", houseNumber: "350", street: "5th Ave",
//     city: "New York", state: "NY", postalCode: "10118",
//     county: "New York County", country: "United States", countryCode: "US"
//   }
```

A complete screen (search field, suggestion list, resolved card and map pin) is in [`example/App.tsx`](example/App.tsx).

## API

### `autocomplete(query, options?) → Promise<AddressSuggestion[]>`

Type-ahead suggestions from Apple Maps.

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `limit` | `number` | `5` | Maximum suggestions returned. |
| `resultTypes` | `"address" \| "pointOfInterest" \| "all"` | `"address"` | What to suggest. |
| `region` | `Region` | none | Bias results toward a region (your country or the user's area). |

Returns `[]` when the module is unavailable, there are no matches, or Apple throttles. Treat an empty array as your cue to fall back. A newer call supersedes an in-flight one (the older promise resolves `[]`).

### `resolve(suggestion | id) → Promise<ResolvedAddress | null>`

Exact coordinates and address components for a suggestion. Suggestion ids are valid **until the next `autocomplete` call**, so resolve on tap. Returns `null` if the id is stale or the place can't be resolved.

### `isAvailable: boolean`

`true` on iOS builds that include the module. Use it to pick a provider up front.

### `US_REGION: Region`

A continental-US region, a sensible default `region` for US-only apps.

### Types

```ts
interface AddressSuggestion { id: string; title: string; subtitle: string }

interface ResolvedAddress {
  latitude: number; longitude: number; name: string;
  houseNumber: string; street: string; city: string;
  state: string;        // "NY" in the US
  postalCode: string; country: string;
  countryCode: string;  // ISO alpha-2, e.g. "US"
  county: string;
}

interface Region { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number }
```

## Android & fallback

Android has no equivalent to `MKLocalSearchCompleter`, but it does ship a **system geocoder**, exposed by [`expo-location`](https://docs.expo.dev/versions/latest/sdk/location/) as `geocodeAsync`. It's also free and key-less, but it **geocodes near-complete addresses rather than autocompleting prefixes**, and some devices don't have a geocoder backend (for example, without Google Play Services).

A provider-agnostic search that uses the phone first and a paid service only when needed:

```ts
import * as Location from "expo-location";
import { Platform } from "react-native";
import * as NativeAddress from "expo-native-address-autocomplete";

type Result = { label: string; detail: string; lat?: number; lng?: number; nativeId?: string };

export async function searchAddresses(query: string): Promise<Result[]> {
  // iOS: Apple Maps autocomplete
  if (NativeAddress.isAvailable) {
    const s = await NativeAddress.autocomplete(query, { region: NativeAddress.US_REGION });
    if (s.length) return s.map((x) => ({ label: x.title, detail: x.subtitle, nativeId: x.id }));
  }

  // Android: system geocoder (best with near-complete addresses)
  if (Platform.OS === "android") {
    try {
      const points = (await Location.geocodeAsync(query)).slice(0, 5);
      const results = await Promise.all(
        points.map(async (p) => {
          const [a] = await Location.reverseGeocodeAsync(p);
          return {
            label: [a?.streetNumber, a?.street].filter(Boolean).join(" ") || a?.name || query,
            detail: [a?.city, a?.region, a?.postalCode].filter(Boolean).join(", "),
            lat: p.latitude,
            lng: p.longitude,
          };
        })
      );
      if (results.length) return results;
    } catch {
      // no geocoder on this device; fall through
    }
  }

  // Fallback: your paid provider (Google Places, Radar, Mapbox…)
  return searchWithPaidProvider(query);
}
```

On select, call `NativeAddress.resolve(result.nativeId)` for iOS results. Android and paid results usually carry coordinates already (Google Places needs a Place Details call).

**Cost profile:** on iOS the paid provider only runs on a native miss. On Android you choose between near-complete-address matching for free, or keeping the paid provider for true prefix autocomplete.

## Notes & limits

- **Throttling.** Apple rate-limits rapid queries. Debounce input (200–300 ms) and avoid querying on every character. Throttled calls resolve to `[]`.
- **Ids are short-lived.** A suggestion id only resolves until the next `autocomplete` call (it maps to the native completion object).
- **Region bias, not a hard filter.** `region` steers results; if you must restrict to one country, filter on `resolve()`'s `countryCode`.
- **Data source.** Results come from Apple Maps, so quality and coverage follow Apple's data, which is generally strong for US street addresses.
- **iOS 26.** The module reads `MKMapItem.placemark`, which is deprecated in iOS 26 in favor of newer address APIs. It still works; migration will follow.
- **Terms.** You're using MapKit through Apple's frameworks, so standard Apple developer terms apply. No separate maps-vendor contract or attribution screen is involved.

## Example app

```sh
git clone https://github.com/Danstett/expo-native-address-autocomplete
cd expo-native-address-autocomplete/example
npm install
npx expo run:ios
```

The example links the library from the parent folder (`"file:.."`) and shows suggestions, on-device resolution and a map pin. The map uses Apple Maps through `react-native-maps`, which also needs no key.

## Background

Extracted from a production restaurant ordering app, where delivery address autocomplete was the main reason the app needed a paid maps API. With the native-first approach, most iOS lookups cost nothing, and the paid service is kept only as a fallback.

## License

[MIT](LICENSE) © 2026 Dylan Anstett
