"use client";
// Slice 0: registers the shared reference/catalog slices into the HTTP slice
// store. These are public, identity-free reads loaded for every role.
import {
  listCities,
  listCourseDefinitions,
  listDistricts,
  listListingTypes,
} from "./catalog";
import { registerSlice } from "./slice-store";

let registered = false;

export function registerCatalogSlices(): void {
  if (registered) return;
  registered = true;
  for (const role of ["guest", "student", "guide", "college", "support", "admin"]) {
    registerSlice(`${role}:districts`, () => listDistricts().then((r) => r.items));
    registerSlice(`${role}:cities`, () => listCities().then((r) => r.items));
    registerSlice(`${role}:listing-types`, () => listListingTypes().then((r) => r.items));
    registerSlice(`${role}:course-definitions`, () => listCourseDefinitions());
  }
}
