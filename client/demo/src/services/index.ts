"use client";
// Active data source facade. Screens import only from "@/services" so the
// persistence layer can switch between the local prototype adapter and HTTP.
export * from "./local/store";
export * from "./local/actions";
export { CATEGORIES, PAGE_KEYS } from "@/data/seed";
export { ApiError } from "./errors";
export { dataSource } from "./config";
