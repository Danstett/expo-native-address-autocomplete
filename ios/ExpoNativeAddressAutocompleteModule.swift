import ExpoModulesCore
import MapKit

/// Apple Maps address autocomplete, on device.
///
/// - `autocomplete` drives `MKLocalSearchCompleter` for type-ahead suggestions.
/// - `resolve` runs `MKLocalSearch` on a tapped suggestion to get exact
///   coordinates and structured address components.
///
/// Both run through the OS: no API key, no per-request billing.
public class ExpoNativeAddressAutocompleteModule: Module {
  private lazy var searcher = AddressSearcher()

  public func definition() -> ModuleDefinition {
    Name("ExpoNativeAddressAutocomplete")

    AsyncFunction("autocomplete") { (query: String, options: AutocompleteOptions, promise: Promise) in
      self.searcher.complete(query: query, options: options, promise: promise)
    }.runOnQueue(.main)

    AsyncFunction("resolve") { (id: String, promise: Promise) in
      self.searcher.resolve(id: id, promise: promise)
    }.runOnQueue(.main)
  }
}

struct RegionRecord: Record {
  @Field var latitude: Double = 0
  @Field var longitude: Double = 0
  @Field var latitudeDelta: Double = 0
  @Field var longitudeDelta: Double = 0
}

struct AutocompleteOptions: Record {
  /// Maximum number of suggestions to return.
  @Field var limit: Int = 5
  /// "address" (default), "pointOfInterest", or "all".
  @Field var resultTypes: String = "address"
  /// Bias results toward this region (e.g. the user's area or your country).
  @Field var region: RegionRecord? = nil
}

private final class AddressSearcher: NSObject, MKLocalSearchCompleterDelegate {
  private let completer = MKLocalSearchCompleter()
  private var pending: (promise: Promise, limit: Int)?
  /// Completions from the latest query, keyed by the id handed to JS, so
  /// `resolve` can run MKLocalSearch on the exact completion object.
  private var completions: [String: MKLocalSearchCompletion] = [:]

  override init() {
    super.init()
    completer.delegate = self
  }

  func complete(query: String, options: AutocompleteOptions, promise: Promise) {
    // A newer query supersedes the in-flight one; settle the old promise empty.
    pending?.promise.resolve([[String: String]]())
    pending = (promise, max(1, options.limit))

    switch options.resultTypes {
    case "pointOfInterest": completer.resultTypes = .pointOfInterest
    case "all": completer.resultTypes = [.address, .pointOfInterest]
    default: completer.resultTypes = .address
    }
    if let r = options.region {
      completer.region = MKCoordinateRegion(
        center: CLLocationCoordinate2D(latitude: r.latitude, longitude: r.longitude),
        span: MKCoordinateSpan(latitudeDelta: r.latitudeDelta, longitudeDelta: r.longitudeDelta)
      )
    }

    if query.trimmingCharacters(in: .whitespaces).isEmpty {
      pending = nil
      promise.resolve([[String: String]]())
      return
    }
    // Re-setting the same fragment doesn't fire the delegate, so answer from
    // the current results instead of leaving the promise pending.
    if completer.queryFragment == query && !completer.isSearching {
      completerDidUpdateResults(completer)
      return
    }
    completer.queryFragment = query
  }

  func completerDidUpdateResults(_ completer: MKLocalSearchCompleter) {
    guard let (promise, limit) = pending else { return }
    pending = nil
    completions = [:]
    var out: [[String: String]] = []
    for (i, c) in completer.results.prefix(limit).enumerated() {
      let id = "\(i)|\(c.title)|\(c.subtitle)"
      completions[id] = c
      out.append(["id": id, "title": c.title, "subtitle": c.subtitle])
    }
    promise.resolve(out)
  }

  func completer(_ completer: MKLocalSearchCompleter, didFailWithError error: Error) {
    // No results or throttling: return empty rather than surfacing an error,
    // so callers can fall back to another provider.
    pending?.promise.resolve([[String: String]]())
    pending = nil
  }

  func resolve(id: String, promise: Promise) {
    guard let completion = completions[id] else {
      promise.resolve(nil)
      return
    }
    MKLocalSearch(request: MKLocalSearch.Request(completion: completion)).start { response, _ in
      guard let item = response?.mapItems.first else {
        promise.resolve(nil)
        return
      }
      let p = item.placemark
      promise.resolve([
        "latitude": p.coordinate.latitude,
        "longitude": p.coordinate.longitude,
        "name": item.name ?? "",
        "houseNumber": p.subThoroughfare ?? "",
        "street": p.thoroughfare ?? "",
        "city": p.locality ?? "",
        "state": p.administrativeArea ?? "",
        "postalCode": p.postalCode ?? "",
        "country": p.country ?? "",
        "countryCode": p.isoCountryCode ?? "",
        "county": p.subAdministrativeArea ?? "",
      ] as [String: Any])
    }
  }
}
