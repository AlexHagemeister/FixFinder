import { useEffect, useRef } from "react";
import { map } from "leaflet";
import { ExternalIcon, PinIcon } from "../icons.tsx";
import type { FoundLocation } from "../location/location-detail.ts";
import { locationTiles } from "../location/map-tiles.ts";

export function LocationMapPreview({ location, onChange }: { location: FoundLocation; onChange: () => void }) {
  const element = useRef<HTMLDivElement>(null);
  const { latitude, longitude } = location.detail;

  useEffect(() => {
    const preview = map(element.current!, {
      attributionControl: false,
      zoomControl: false,
      dragging: false,
      keyboard: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      touchZoom: false,
    }).setView([latitude, longitude], 17);
    locationTiles().addTo(preview);
    return () => { preview.remove(); };
  }, [latitude, longitude]);

  return (
    <div className="location-picker-map-wrap location-map-preview">
      <div className="location-map-preview-tiles" ref={element} aria-hidden="true" inert />
      <span className="location-picker-pin" aria-hidden="true"><PinIcon /></span>
      <button
        type="button"
        aria-label="Change location on the map"
        aria-describedby="result-location"
        onClick={onChange}
      />
      {/* OpenStreetMap's credit sits in the map's corner, above the button that covers the map, so it stays a link of its
          own without a line of its own under the map (Nielsen 8). */}
      <a
        className="map-credit"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
      >
        © OpenStreetMap contributors
        <ExternalIcon />
      </a>
    </div>
  );
}
