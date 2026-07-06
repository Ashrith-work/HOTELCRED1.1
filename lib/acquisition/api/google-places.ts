// Google Places API (New) client.
// Key: process.env.GOOGLE_PLACES_API_KEY — absent key = sources return null
// ("not assessed"), never fabricated data.
// Responses cached 24h keyed by place_id so live tests don't fluctuate scores.

import { cacheGet, cacheSet, hotelCacheKey } from '@/lib/cache';
import type { HotelRef } from '@/types';
import { fetchJson } from './http';

const PLACES_BASE = 'https://places.googleapis.com/v1';

const DETAILS_FIELDS = [
  'id',
  'displayName',
  'rating',
  'userRatingCount',
  'reviews',
  'regularOpeningHours',
  'nationalPhoneNumber',
  'internationalPhoneNumber',
  'websiteUri',
  'editorialSummary',
  'photos',
  'types',
  'formattedAddress',
].join(',');

export interface PlaceDetails {
  id: string;
  displayName?: { text: string };
  rating?: number;
  userRatingCount?: number;
  reviews?: {
    publishTime?: string;
    rating?: number;
    text?: { text?: string };
  }[];
  regularOpeningHours?: unknown;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  editorialSummary?: { text?: string };
  photos?: unknown[];
  types?: string[];
  formattedAddress?: string;
}

export function placesApiKey(): string | null {
  return process.env.GOOGLE_PLACES_API_KEY || null;
}

/** Resolve a place_id from the hotel name (+city) via Text Search. */
export async function resolvePlaceId(hotel: HotelRef): Promise<string | null> {
  if (hotel.placeId) return hotel.placeId;
  const key = placesApiKey();
  if (!key) return null;

  const cacheKey = hotelCacheKey('places-resolve', hotel.id);
  const cached = cacheGet<string>(cacheKey);
  if (cached) return cached;

  const res = await fetchJson<{ places?: { id: string }[] }>(`${PLACES_BASE}/places:searchText`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.id',
    },
    body: JSON.stringify({
      textQuery: [hotel.name, hotel.city].filter(Boolean).join(', '),
    }),
  });

  const id = res.ok ? res.data?.places?.[0]?.id ?? null : null;
  if (id) cacheSet(cacheKey, id);
  return id;
}

/** Place details, cached 24h by place_id (the hotel-dedupe key). */
export async function fetchPlaceDetails(hotel: HotelRef): Promise<
  | { ok: true; details: PlaceDetails; placeId: string }
  | { ok: false; error: string }
> {
  const key = placesApiKey();
  if (!key) return { ok: false, error: 'GOOGLE_PLACES_API_KEY not set' };

  const placeId = await resolvePlaceId(hotel);
  if (!placeId) return { ok: false, error: 'could not resolve place_id for hotel' };

  const cacheKey = hotelCacheKey('places-details', placeId);
  const cached = cacheGet<PlaceDetails>(cacheKey);
  if (cached) return { ok: true, details: cached, placeId };

  const res = await fetchJson<PlaceDetails>(`${PLACES_BASE}/places/${encodeURIComponent(placeId)}`, {
    headers: {
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': DETAILS_FIELDS,
    },
  });

  if (!res.ok || !res.data) {
    return { ok: false, error: res.error ?? 'empty Places response' };
  }
  cacheSet(cacheKey, res.data);
  return { ok: true, details: res.data, placeId };
}
