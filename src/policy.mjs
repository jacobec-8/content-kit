// The security policy for the editor page (/admin). Unlike a site's public pages it may reach GitHub
// (to read and save content) and the login service; it loads no code from anywhere but the site.

export const EDITOR_PATH = '/admin';

/** @param {string} urlPath a request path, with or without a query string */
export const isEditorPath = (urlPath) => {
  const path = urlPath.split('?')[0];
  return path === EDITOR_PATH || path.startsWith(`${EDITOR_PATH}/`);
};

/**
 * The Content-Security-Policy for the editor page. The icon font is the one thing fetched from a CDN,
 * and the editor still works without it.
 * @param {string} loginUrl this site's space in the login service
 * @returns {string}
 */
export function editorPolicy(loginUrl) {
  const login = new URL(loginUrl);
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob: data:",
    "font-src 'self' https://cdn.jsdelivr.net",
    `connect-src 'self' blob: data: https://api.github.com https://www.githubstatus.com ${login.origin} wss://${login.host}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    // Connecting the site's GitHub App (one-time setup) submits a form to GitHub.
    "form-action 'self' https://github.com",
  ].join('; ');
}
