# Changes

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
