export function isLocalDatabaseUrl(value) {
  try {
    const url = new URL(value);
    return ["postgres:", "postgresql:"].includes(url.protocol)
      && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      && url.port === "54322"
      && url.pathname === "/postgres"
      && !url.search && !url.hash;
  } catch {
    return false;
  }
}
