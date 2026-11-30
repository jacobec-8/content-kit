# Changes

## 0.5.0

- `defineSite({ brand })`: the editor in the site's look. `logo` (sign-in page, the editor's corner,
  the browser tab), `color` (buttons and highlights), `background` (a tint for the pages) and `bar`
  (a strip across the top of every screen). Colours and the bar are written to `/admin/theme.css`.
- A named site's editor is called "<name> website editor" instead of "Sveltia CMS".

## 0.4.0

- Each site publishes the version it runs at `/admin/version.json` (`{ contentKit, editor }`).
- `defineSite({ name })`: the site's name, shown in the editor's browser tab.

## 0.3.0

- `content-kit-browser`: browser tools for setting a site's editor up and checking it end to end
  (`sign-in`, `edit-field`, `wait-for-text`, `compare`, `users`, `commit-author`, `create-admin`).
  Playwright is an optional extra that only these tools need.

## 0.2.0

- `richText` fields for long formatted text (Markdown), such as policy pages.

## 0.1.0

- Field builders, content checks, the generated editing form, the pinned editor at `/admin`, the
  `/admin` security policy, and `<Rich>` for React.
