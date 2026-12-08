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
   npm install github:jacobec-8/content-kit#v0.6.0
   ```

2. Describe the site in `content.config.mjs` at its root:

   ```js
   import { defineSite, group, image, lines, link, text } from 'content-kit';

   export default defineSite({
     name: 'Example Bakery',                                // the editor is called "Example Bakery website editor"
     brand: {                                               // optional: the editor in the site's look
       logo: '/logo.png',                                   // a picture on the site, outside the uploads folder
       color: '#8a4b2a',                                    // buttons and highlights
       background: '#f7efe6',                               // optional: a pale colour the pages are tinted with
       bar: { title: 'Website editor', note: 'Built by Example Studio' }, // optional: a strip across the top
     },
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
| `date` | A day, from a day picker that starts at today | `"2026-01-31"` |
| `image` | A picture chosen from or uploaded to the uploads folder (resized to WebP on upload) | Path |
| `video` | A short video in the uploads folder | Path |
| `choice` | One of a fixed set of values | String |
| `toggle` | A tick box | `true` / `false` |
| `group` | A set of fields edited together | Object |

Every builder takes `(name, label, options)`. Options: `description` (help under the field),
`optional`, `max` (length), `list: { min, max }` (a repeatable field), `itemLabel`, `summary`, and
`tokens` (the `{placeholders}` a text may contain).

## Folders: content the owner can add to

`files` are fixed screens. A folder is a list the owner adds entries to, such as blog posts: each
entry is one JSON file in the folder, named after its title when the owner creates it.

```js
import { date, defineSite, image, lines, richText, text, toggle } from 'content-kit';

export default defineSite({
  // ...
  folders: [
    {
      name: 'posts',                                  // checkSite(...).posts is the list of entries
      label: 'Blog posts',                            // the editor's section
      itemLabel: 'Post',                              // one entry
      path: 'content/posts',                          // the folder in the repository
      sort: { field: 'date', newestFirst: true },     // how the editor's list opens
      summary: ['title', 'date'],                     // what each row of that list shows
      filters: [{ label: 'Hidden posts', field: 'published', is: false }],
      fields: [
        text('title', 'Title'),
        date('date', 'Date'),
        richText('body', 'Post'),
        image('picture', 'Picture', { optional: true }),
        toggle('published', 'Show on the site'),
      ],
    },
  ],
});
```

- `title` names the text field a new entry's file is named after (default `title`). "Hello, World!"
  becomes `hello-world.json`; a second entry with the same title becomes `hello-world-1.json`.
  Renaming an entry later does not rename its file, so its address on the site can stay the same.
- `add: false` and `remove: false` stop the owner creating or deleting entries.
- Every entry has `slug`, the name of its file without `.json`: lower-case letters, numbers and
  hyphens, so it is safe to use as a web address. A field may not be called `slug`.
- A folder with no entries need not exist: its list is empty.
- The site decides what to do with an entry, for example leaving out posts whose `published` is
  unticked. Nothing is hidden by the kit.

- A folder needs a path of its own: not inside another folder, not holding a content file, and not
  inside the public folder, where every file (hidden entries too) would be published as it is.
- An entry holds only the folder's fields and `slug`; anything else in its file is left out.

Outside React, `markdown(text)` from `content-kit/markdown` turns a `richText` field into safe HTML.
Headings, bold, italics, links, lists, quotes, rules and struck-through text get through; anything
else typed, including HTML, tables and code, is shown as text, and a link only if a `link` field
would accept it.

## Commands

| Command | What it does |
|---|---|
| `content-kit check` | Checks every content file, including that uploaded pictures and videos exist |
| `content-kit editor` | Writes the editor page, the editor and the site's form into `public/admin/` |
| `content-kit prepare` | `check`, then `editor` |
| `content-kit policy` | Prints the Content-Security-Policy for `/admin` |

## Browser tools

`content-kit-browser` drives a site's editor in a real browser (your installed Chrome, with no
window), to set a site up and to prove that editing works end to end. It needs Playwright, which is
not installed with the package: `npm install --no-save playwright`.

| Command | What it does |
|---|---|
| `sign-in` | Signs in and lists the screens the editor opens on |
| `edit-field "<screen>" <field path> "<text>" [--section "<section>"]` | Sets one text field and saves |
| `wait-for-text <page> "<text>" [--gone] [--timeout <seconds>]` | Waits until a page of the site shows the text, for example after a save |
| `compare <address before> <address after> [pages file]` | Checks that two copies of a site read the same and link to the same places |
| `users list` \| `users add <username> "<name>" <file> [--first-sign-in]` \| `users delete "<name>"` | As an admin: the people who can sign in |
| `commit-author app\|person` | As an admin: who GitHub records as the author of saves |
| `create-admin <username>` | A new site's first step: creates its first admin with the login service's admin secret |

They read their settings from the environment, so no address or password is written into a command:

```sh
export EDITOR_SITE=https://www.example.com      # the site; its editor is at /admin
export EDITOR_LOGIN=~/keys/example-admin.json   # { "username": "...", "password": "..." }
npx content-kit-browser sign-in
npx content-kit-browser edit-field "Home page" hero.title "A new headline"
npx content-kit-browser wait-for-text / "A new headline"
```

- A **field path** is the field's place in the content file: `hero.title`, `flavors.0.name`.
- **New logins are saved to a file, never printed**, readable only by you, and an existing file is
  never replaced. `users add` saves the temporary password to pass on (the person chooses their own
  the first time they sign in); with `--first-sign-in` it finishes that first sign-in with a
  generated password, which gives a login that a test can use.
- `create-admin` reads the admin secret from `ADMIN_SECRET_FILE` (a JSON file holding
  `{ "ADMIN_SECRET": "..." }`) and saves the new admin's login to the `EDITOR_LOGIN` file. The step
  after it, "Connect to GitHub", is done by hand in your own browser.
- `compare` reads one page per line from the pages file (`/`, `/about`, …). A page with no links at
  all is reported as "not a page": that is what a mistyped address looks like on most sites.

## Things to know

- **Typed text is never treated as HTML.** `rich()`, `esc()` and `<Rich>` escape first; a line break and
  `*italics*` are the only formatting.
- **The editor's version is this package's version.** Updating the package in a site updates its
  editor; nothing is loaded from a CDN except the editor's icon font. Each site says which version it
  runs at `/admin/version.json`, so one check can tell whether every site is up to date.
- **The editor's look is partly ours.** The name and logo are settings of Sveltia CMS. The colours and
  the bar (`brand`) are a stylesheet laid over it, written to `/admin/theme.css`: look at a branded
  editor in light and in dark whenever `EDITOR_VERSION` changes. A colour too pale for white writing
  is darkened for buttons. "Powered by Sveltia CMS" stays on the sign-in page.
- **Saving commits to the repository.** The site needs something that redeploys on every push, and the
  editor's Commit Author setting should be "The GitHub App, with the person as co-author": some hosts
  only deploy commits by the repository owner or by a GitHub App.
- **Vercel's free plan refuses to deploy a save made in the person's own name.** Set the commit
  author to the app once per site: `content-kit-browser commit-author app`.
- **Keep the login service's admin secret in a password manager.** It is the master key for every
  site on that service.

## Develop

```sh
npm install
npm test
```
