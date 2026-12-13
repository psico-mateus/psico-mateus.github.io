const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function secureTransportRedirect(request: Request): Response | null {
  const url = new URL(request.url);
  if (url.protocol !== "http:" || LOOPBACK_HOSTS.has(url.hostname)) return null;

  url.protocol = "https:";
  return withSecurityHeaders(
    new Response(null, {
      status: 308,
      headers: { Location: url.toString() },
    }),
    url.pathname,
  );
}

type ScriptElement = { setAttribute(name: string, value: string): void };
type HTMLRewriterInstance = {
  on(selector: string, handlers: { element(element: ScriptElement): void }): HTMLRewriterInstance;
  transform(response: Response): Response;
};
type HTMLRewriterConstructor = new () => HTMLRewriterInstance;

function scriptNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/**
 * Só scripts do próprio portal rodam. Em páginas HTML, cada resposta ganha um
 * nonce novo, posto em todos os <script> pelo HTMLRewriter do Worker; os
 * scripts embutidos pelo framework continuam rodando e qualquer outro é barrado.
 */
export function contentSecurityPolicy(nonce: string | null): string {
  const scripts = nonce ? `script-src 'self' 'nonce-${nonce}'` : "script-src 'self'";
  return `default-src 'self'; ${scripts}; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://psico-mateus.github.io; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'`;
}

export function withSecurityHeaders(response: Response, pathname: string): Response {
  const isHtml = response.headers.get("content-type")?.includes("text/html") ?? false;
  const Rewriter = (globalThis as { HTMLRewriter?: HTMLRewriterConstructor }).HTMLRewriter;
  let nonce: string | null = null;
  if (isHtml && Rewriter && response.body) {
    const pageNonce = scriptNonce();
    response = new Rewriter()
      .on("script", { element(element) { element.setAttribute("nonce", pageNonce); } })
      .transform(response);
    nonce = pageNonce;
  }
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", contentSecurityPolicy(nonce));
  headers.set("Strict-Transport-Security", "max-age=31536000");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (pathname.startsWith("/api/") || isHtml) {
    headers.set("Cache-Control", "no-store, max-age=0");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
