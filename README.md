# content-kit

Owner-editable content for code-based websites.

- **Content lives in JSON files in the site's own repository.** Handing the repository to another
  developer hands over everything.
- **The owner edits at `/admin`** with a fixed copy of [Sveltia CMS](https://sveltiacms.app), signing in
  with a username and password through a [Sveltia CMS Additions](https://github.com/sveltia/sveltia-cms-additions)
  login service. No GitHub account needed.
- **Every value is checked before the site uses it.** A bad edit stops the build with a message naming
  the file and field, so the previous version stays live.
- **One list of fields** per site drives both the editing form and the checks, so they cannot disagree.

It has no opinion about the framework: content is plain JSON that any build can import.

## Add it to a site

1. Install it at a pinned version:

   ```sh
   npm install github:jacobec-8/content-kit#v0.2.0
   ```

2. Describe the site in `content.config.mjs` at its root:

   ```js
   import { defineSite, group, image, lines, link, text } from 'content-kit';

   export default defineSite({
     editor: {
       repo: 'owner/site',                                  // where the editor saves
       loginUrl: 'https://<login-service>/t/<site>',        // this site's space in the login service
     },
     media: { input: 'public/uploads', output: '/uploads' }, // the defaults
     files: [
       {
         name: 'home',
         label: 'Home page',
         path: 'content/home.json',
         fields: [
           text('heading', 'Heading'),
           lines('intro', 'Introduction', { description: 'Press Enter to start a new line.' }),
           image('photo', 'Photo'),
           group('button', 'Button', [text('label', 'Text'), link('href', 'Where it leads')]),
         ],
       },
     ],
   });
   ```

3. Put the values in `content/home.json`, and use them in the page:

   ```jsx
   import home from '../content/home.json';
   import { Rich } from 'content-kit/react';

   <h1>{home.heading}</h1>
   <p><Rich text={home.intro} /></p>
   ```

   Outside React, `rich(text)` and `esc(text)` from `content-kit/format` return safe HTML.

4. Run the kit before the build and the dev server, and ignore the generated editor:

   ```json
   "scripts": { "prebuild": "content-kit prepare", "predev": "content-kit prepare" }
   ```

   ```gitignore
   public/admin/
   ```

5. Serve `/admin` with the policy printed by `content-kit policy` (a Content-Security-Policy that
   lets that one page reach GitHub and the login service), create the site's space in the login
   service, and connect its GitHub App to the repository from the editor's "Use Admin Secret" screen.

## Field kinds

| Builder | The owner sees | Stored as |
|---|---|---|
| `text` | One line of text | String |
| `lines` | Text over several lines; `*stars*` make italics | String |
| `richText` | A long formatted text (headings, bold, italics, links, lists), e.g. a policy page | Markdown string |
| `link` | A link: `/page`, `#section`, `https://…` or `mailto:…` | String |
| `email` | An email address | String |
| `image` | A picture chosen from or uploaded to the uploads folder (resized to WebP on upload) | Path |
| `video` | A short video in the uploads folder | Path |
| `choice` | One of a fixed set of values | String |
| `toggle` | A tick box | `true` / `false` |
| `group` | A set of fields edited together | Object |

Every builder takes `(name, label, options)`. Options: `description` (help under the field),
`optional`, `max` (length), `list: { min, max }` (a repeatable field), `itemLabel`, `summary`, and
`tokens` (the `{placeholders}` a text may contain).

## Commands

| Command | What it does |
|---|---|
| `content-kit check` | Checks every content file, including that uploaded pictures and videos exist |
| `content-kit editor` | Writes the editor page, the editor and the site's form into `public/admin/` |
| `content-kit prepare` | `check`, then `editor` |
| `content-kit policy` | Prints the Content-Security-Policy for `/admin` |

## Things to know

- **Typed text is never treated as HTML.** `rich()`, `esc()` and `<Rich>` escape first; a line break and
  `*italics*` are the only formatting.
- **The editor's version is this package's version.** Updating the package in a site updates its
  editor; nothing is loaded from a CDN except the editor's icon font.
- **Saving commits to the repository.** The site needs something that redeploys on every push, and the
  editor's Commit Author setting should be "The GitHub App, with the person as co-author": some hosts
  only deploy commits by the repository owner or by a GitHub App.
- **Keep the login service's admin secret in a password manager.** It is the master key for every
  site on that service.

## Develop

```sh
npm install
npm test
```
