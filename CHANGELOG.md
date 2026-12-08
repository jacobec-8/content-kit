# Changes

## 0.6.0

- `defineSite({ folders })`: content the owner can add to, such as blog posts or reviews. Each entry
  is one JSON file in the folder, named after its title when it is created. The editor gets a
  section per folder to add, edit and delete entries, with an opening sort order, the fields shown
  on each row, and ready-made filters. `checkSite` returns a folder's entries as a list, each with
  `slug`, the name of its file.
- `date` fields: a calendar day, chosen in the owner's own time zone and stored as `2026-01-31`.
- `content-kit/markdown`: `markdown(text)` turns a `richText` field into safe HTML for sites that
  are not built with React.
- The form writer handles a list that mixes plain values and groups.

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
