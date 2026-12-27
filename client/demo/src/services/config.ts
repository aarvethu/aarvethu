export type DataSource = "local" | "http";

// The standalone demo is always local: every read and write is served from the
// mocked seed store in src/data, with zero env vars required.
export const dataSource: DataSource = "local";
