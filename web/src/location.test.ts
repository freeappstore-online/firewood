// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { locate } from './listings';

afterEach(() => vi.unstubAllGlobals());

it('requests a fresh accurate fix and retains the device measurement time', async () => {
  const timestamp = Date.now();
  const getCurrentPosition = vi.fn((success: PositionCallback, _error?: PositionErrorCallback | null, _options?: PositionOptions) => success({
    coords: { latitude: -37.76, longitude: 144.96, accuracy: 12 }, timestamp,
  } as GeolocationPosition));
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
  await expect(locate()).resolves.toEqual({ lat: -37.76, lon: 144.96, accuracy: 12, measuredAt: timestamp });
  expect(getCurrentPosition.mock.calls[0][2]).toEqual({ enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 });
});

it.each([
  { latitude: 91, longitude: 0, accuracy: 12 },
  { latitude: 0, longitude: NaN, accuracy: 12 },
  { latitude: 0, longitude: 0, accuracy: -1 },
])('refuses invalid GPS readings: %j', async (coords) => {
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (success: PositionCallback) => {
    success({ coords, timestamp: Date.now() } as GeolocationPosition);
  } } });
  await expect(locate()).rejects.toThrow('valid GPS location');
});
