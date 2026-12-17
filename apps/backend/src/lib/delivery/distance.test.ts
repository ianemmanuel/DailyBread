import { describe, expect, it } from "vitest"
import { haversineMeters } from "./distance"

/*
 * Pins the distance arithmetic moved from @repo/geo (geography slice 12). The
 * expected values were produced by the original @repo/geo implementation
 * before the package was deleted, so the move cannot have changed a result.
 */
const GOLDEN: [number, number, number, number, number][] = [
  [-1.2921, 36.8219, -1.2921, 36.8219, 0],
  [-1.2921, 36.8219, -1.3, 36.83, 1257.962058354283],
  [-1.2921, 36.8219, -4.0435, 39.6682, 439923.8695876966],
  [0, 0, 0, 180, 20015114.442035925],
  [51.5074, -0.1278, 40.7128, -74.006, 5570229.873656523],
  [89.9, 0, -89.9, 180, 20015114.442035925],
]

describe("haversineMeters", () => {
  it.each(GOLDEN)("(%f, %f) → (%f, %f) is unchanged by the move", (aLat, aLng, bLat, bLng, want) => {
    expect(haversineMeters({ latitude: aLat, longitude: aLng }, { latitude: bLat, longitude: bLng })).toBe(want)
  })

  it("is symmetric", () => {
    const a = { latitude: -1.2921, longitude: 36.8219 }, b = { latitude: -4.0435, longitude: 39.6682 }
    expect(haversineMeters(a, b)).toBe(haversineMeters(b, a))
  })
})
