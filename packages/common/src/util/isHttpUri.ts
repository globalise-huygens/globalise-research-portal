export function isHttpUri(uri: string): boolean {
  return /^https?:\/\//i.test(uri);
}
