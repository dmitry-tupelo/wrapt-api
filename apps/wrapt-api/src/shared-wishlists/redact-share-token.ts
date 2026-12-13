// Any segment after /shared/, valid token or not: a mistyped link is still
// close to a real one. Case-insensitive because Express routes /SHARED/ too.
const SHARED_PATH_TOKEN = /\/shared\/[^/?#]*/i;

/**
 * A share token is a key to the wishlist: whoever reads the logs could open
 * it. Applied to the request URL before pino-http writes it.
 */
export function redactShareToken(url: string): string {
  return url.replace(SHARED_PATH_TOKEN, '/shared/[REDACTED]');
}
