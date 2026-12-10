// Loaded with NODE_OPTIONS=--import in CI: fail server-side fetch calls to
// hosts other than localhost, so e2e tests never depend on live services
const originalFetch = globalThis.fetch;

globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== 'localhost') {
    throw new Error(`Blocked server-side request to ${url.href}, add it to the e2e mock server`);
  }
  return originalFetch(input, init);
};
