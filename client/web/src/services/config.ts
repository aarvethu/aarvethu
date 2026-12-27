export type DataSource = "local" | "http";

export const dataSource: DataSource = process.env.NEXT_PUBLIC_DATA_SOURCE === "http" ? "http" : "local";
