import NativeLocation from './specs/NativeLocation';
import {nativeModule} from './capability';
import {DISTRICTS_BY_STATE, INDIA_STATES} from '@mobile/lib/india';

export type DetectedLocation = {state: string; district: string; city: string; latitude: number; longitude: number};

const MOCK: DetectedLocation = {state: 'Tamil Nadu', district: 'Coimbatore', city: 'Coimbatore', latitude: 11.0168, longitude: 76.9558};
const module = () => nativeModule('Location', 'location', NativeLocation);

function coordinates(value: string): {latitude: number; longitude: number} {
  try {
    const data = JSON.parse(value) as {latitude?: unknown; longitude?: unknown};
    return {latitude: Number(data.latitude), longitude: Number(data.longitude)};
  } catch {
    return {latitude: MOCK.latitude, longitude: MOCK.longitude};
  }
}

function address(value: string): {state: string; district: string; city: string} {
  try {
    const data = JSON.parse(value) as {state?: unknown; district?: unknown; city?: unknown};
    return {
      state: typeof data.state === 'string' ? data.state : '',
      district: typeof data.district === 'string' ? data.district : '',
      city: typeof data.city === 'string' ? data.city : '',
    };
  } catch {
    return {state: '', district: '', city: ''};
  }
}

/**
 * GPS + native reverse geocode, matched against the shared India reference.
 * The server remains the single source of truth: this only fills form inputs.
 * Mock sandbox returns the documented Coimbatore fixture.
 */
export async function detectLocation(): Promise<DetectedLocation> {
  const native = module();
  if (!native) {
    return MOCK;
  }
  const status = await native.requestPermission();
  if (status !== 'granted') {
    throw new Error('Location permission is required to detect your city');
  }
  const point = coordinates(await native.getCurrentPosition());
  const found = address(await native.reverseGeocode(point.latitude, point.longitude));
  const state = INDIA_STATES.includes(found.state) ? found.state : '';
  const district = DISTRICTS_BY_STATE[state]?.includes(found.district) ? found.district : '';
  return {state, district, city: found.city || district, latitude: point.latitude, longitude: point.longitude};
}
