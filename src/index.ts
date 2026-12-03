import { requireOptionalNativeModule } from "expo";

/** A type-ahead suggestion from Apple Maps. Has no coordinates — call `resolve`. */
export interface AddressSuggestion {
  /** Opaque id; pass to `resolve`. Valid until the next `autocomplete` call. */
  id: string;
  /** e.g. "350 5th Ave" */
  title: string;
  /** e.g. "New York, NY, United States" */
  subtitle: string;
}

/** A resolved place: exact coordinates + structured address components. */
export interface ResolvedAddress {
  latitude: number;
  longitude: number;
  /** Place name (for addresses this is usually the street address). */
  name: string;
  houseNumber: string;
  street: string;
  city: string;
  /** State / province. Two-letter code in the US (e.g. "NY"). */
  state: string;
  postalCode: string;
  country: string;
  /** ISO 3166-1 alpha-2, e.g. "US". */
  countryCode: string;
  county: string;
}

export interface Region {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface AutocompleteOptions {
  /** Max suggestions to return. Default 5. */
  limit?: number;
  /** What to suggest. Default "address". */
  resultTypes?: "address" | "pointOfInterest" | "all";
  /** Bias results toward a region (the user's area, or your service country). */
  region?: Region;
}

interface NativeModule {
  autocomplete(query: string, options: AutocompleteOptions): Promise<AddressSuggestion[]>;
  resolve(id: string): Promise<ResolvedAddress | null>;
}

const native = requireOptionalNativeModule<NativeModule>("ExpoNativeAddressAutocomplete");

/**
 * True on iOS builds that include the native module. False on Android, web,
 * and Expo Go — use this to decide when to fall back to another provider.
 */
export const isAvailable = native != null;

/**
 * Type-ahead suggestions from Apple Maps (`MKLocalSearchCompleter`).
 * Resolves to `[]` when unavailable, on no results, or when Apple throttles —
 * so an empty array is your cue to fall back.
 */
export async function autocomplete(
  query: string,
  options: AutocompleteOptions = {}
): Promise<AddressSuggestion[]> {
  if (!native) return [];
  return native.autocomplete(query, { limit: 5, resultTypes: "address", ...options });
}

/**
 * Exact coordinates + address components for a suggestion (`MKLocalSearch`).
 * Resolves to `null` if the suggestion is stale or can't be resolved.
 */
export async function resolve(suggestion: AddressSuggestion | string): Promise<ResolvedAddress | null> {
  if (!native) return null;
  return native.resolve(typeof suggestion === "string" ? suggestion : suggestion.id);
}

/** Continental US — a sensible default `region` for US-only apps. */
export const US_REGION: Region = {
  latitude: 39.5,
  longitude: -98.35,
  latitudeDelta: 30,
  longitudeDelta: 62,
};
