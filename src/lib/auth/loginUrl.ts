/**
 * Request header the middleware uses to pass the current page's path and query on to
 * server components, which cannot read the URL themselves.
 */
export const CURRENT_PATH_HEADER = 'x-lagoon-current-path';

/**
 * The login route's URL, carrying the page the user is on as `callbackUrl`
 * so that they are sent back to it once they have logged in.
 */
export const getLoginUrl = (currentUrl: URL): URL => {
  const loginUrl = new URL('/api/login', currentUrl);
  loginUrl.searchParams.set('callbackUrl', currentUrl.pathname + currentUrl.search);
  return loginUrl;
};

/**
 * The login route as a path, for code that only knows the current page's path, such as
 * server components. Anything that is not a path on this site falls back to a plain login.
 */
export const getLoginPath = (currentPath: string | null): string => {
  const base = 'http://localhost';
  if (currentPath && URL.canParse(currentPath, base)) {
    const currentUrl = new URL(currentPath, base);
    if (currentUrl.origin === base) {
      const loginUrl = getLoginUrl(currentUrl);
      return loginUrl.pathname + loginUrl.search;
    }
  }
  return '/api/login';
};
