// Bundle-time replacement for Node's "url" module in the Worker bundles (scripts/build-dashboard.mjs, --alias:url).
// @x402/extensions (Bazaar) imports only domainToASCII from "url", to check an icon URL's host. The deployed Workers run
// without the nodejs_compat flag (server/deploy/prebuilt.toml), so the bundle cannot import "url": this shim gives the
// same answer for a host name through the WHATWG URL parser (IDNA to ASCII), and "" for anything that is not a plain
// host name, as Node does for an invalid domain. Tests and local scripts on Node keep using Node's own module.
export function domainToASCII(domain) {
  const s = String(domain ?? '');
  if (!s || /[\s/?#@:[\]\\%]/.test(s)) return '';
  try {
    const host = new URL(`http://${s}/`).hostname;
    return host && !host.startsWith('[') ? host : '';
  } catch {
    return '';
  }
}
export default { domainToASCII };
