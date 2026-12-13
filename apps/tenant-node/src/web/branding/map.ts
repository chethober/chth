export interface BrandingAddress {
  province_fa?: string;
  province_en?: string;
  city_fa?: string;
  city_en?: string;
  street_fa?: string;
  street_en?: string;
  postal_code?: string;
  lat?: number | null;
  lng?: number | null;
  directions_fa?: string;
  directions_en?: string;
  parking_fa?: string;
  parking_en?: string;
  map_provider?: 'osm' | 'neshan' | 'balad';
}

export interface MapProviderAdapter {
  readonly id: string;
  embedUrl(lat: number, lng: number): string;
  staticLinkUrl(lat: number, lng: number): string;
}

export const osmMapAdapter: MapProviderAdapter = {
  id: 'osm',
  embedUrl(lat: number, lng: number): string {
    const delta = 0.006;
    const bbox = `${(lng - delta).toFixed(5)},${(lat - delta).toFixed(5)},${(lng + delta).toFixed(5)},${(lat + delta).toFixed(5)}`;
    return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat.toFixed(6)},${lng.toFixed(6)}`;
  },
  staticLinkUrl(lat: number, lng: number): string {
    return `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=16/${lat.toFixed(6)}/${lng.toFixed(6)}`;
  },
};

export function getMapDeepLinks(addr: BrandingAddress): {
  neshan: string;
  balad: string;
  google: string;
  osm: string;
} {
  const lat = Number(addr.lat);
  const lng = Number(addr.lng);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
  const query = encodeURIComponent(
    [addr.province_fa || addr.province_en, addr.city_fa || addr.city_en, addr.street_fa || addr.street_en]
      .filter(Boolean)
      .join(', ') || 'Tehran',
  );
  if (!hasCoords) {
    return {
      neshan: `https://neshan.org/maps/search/${query}`,
      balad: `https://balad.ir/search?q=${query}`,
      google: `https://www.google.com/maps/search/?api=1&query=${query}`,
      osm: `https://www.openstreetmap.org/search?query=${query}`,
    };
  }
  const latStr = lat.toFixed(6);
  const lngStr = lng.toFixed(6);
  return {
    neshan: `https://neshan.org/maps/@${latStr},${lngStr},16z`,
    balad: `https://balad.ir/location?latitude=${latStr}&longitude=${lngStr}&zoom=16`,
    google: `https://www.google.com/maps/search/?api=1&query=${latStr},${lngStr}`,
    osm: osmMapAdapter.staticLinkUrl(lat, lng),
  };
}
