export const isBasesEnabled =
  process.env.NODE_ENV === "development" ||
  (process.env.ENABLE_BASES_PAGES === "true" && !process.env.VERCEL);
