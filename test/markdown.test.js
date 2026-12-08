// Formatted text (richText fields) is stored as Markdown. markdown() turns it into HTML for sites
// that are not built with React, allowing only the formatting the editor's toolbar offers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdown } from '../src/markdown.mjs';

test('the toolbar’s formatting becomes HTML', () => {
  const html = markdown('## Why tallow\n\nIt is **rich** and *simple*.\n\n### Steps\n\n- Warm it\n- Smooth it on\n\n1. First\n2. Then\n\nRead [the story](/about) or [our shop](https://example.com/shop).');
  assert.match(html, /<h2>Why tallow<\/h2>/);
  assert.match(html, /<p>It is <strong>rich<\/strong> and <em>simple<\/em>\.<\/p>/);
  assert.match(html, /<h3>Steps<\/h3>/);
  assert.match(html, /<ul>\s*<li>Warm it<\/li>\s*<li>Smooth it on<\/li>\s*<\/ul>/);
  assert.match(html, /<ol>\s*<li>First<\/li>\s*<li>Then<\/li>\s*<\/ol>/);
  assert.match(html, /<a href="\/about">the story<\/a>/);
  assert.match(html, /<a href="https:\/\/example\.com\/shop" rel="noopener noreferrer">our shop<\/a>/);
});

test('a line break inside a paragraph is kept', () => {
  assert.match(markdown('one\ntwo'), /<p>one<br>two<\/p>/);
});

test('headings stay within the two sizes a page section uses', () => {
  assert.match(markdown('# Top'), /<h2>Top<\/h2>/);
  assert.match(markdown('##### Small'), /<h3>Small<\/h3>/);
});

test('nothing typed can become markup or a dangerous link', () => {
  const html = markdown('<script>alert(1)</script>\n\nHello <b onclick="x()">there</b> & "you"\n\n[click](javascript:alert(1)) [data](data:text/html,x) [odd](//evil.example)\n\n![a picture](https://evil.example/x.png)\n\n<img src=x onerror=alert(1)>');
  assert.doesNotMatch(html, /<script|<b |<img|<a |href=/, 'no tag of the owner’s making, and no link at all here');
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /Hello &lt;b onclick=&quot;x\(\)&quot;&gt;there&lt;\/b&gt; &amp; &quot;you&quot;/);
  assert.match(html, /click data odd/, 'a link the site would not accept is shown as plain text');
  assert.match(html, /a picture/, 'a picture is shown as its description');
  assert.doesNotMatch(markdown('[x](https://a.example/"onmouseover="y)'), /"onmouseover="/);
});

test('empty or missing text is empty HTML', () => {
  assert.equal(markdown(''), '');
  assert.equal(markdown(undefined), '');
});

test('a link inside a link’s text is shown as text, so links never nest', () => {
  const html = markdown('[see <https://y.example> now](/x)');
  assert.equal((html.match(/<a /g) ?? []).length, 1);
  assert.match(html, /<a href="\/x">see https:\/\/y\.example now<\/a>/);
});

test('quotes, rules and struck-through text are kept; tables and code are shown as typed', () => {
  assert.match(markdown('> A quote'), /<blockquote>\s*<p>A quote<\/p>\s*<\/blockquote>/);
  assert.match(markdown('one\n\n---\n\ntwo'), /<hr>/);
  assert.match(markdown('~~old~~ new'), /<del>old<\/del> new/);
  const table = markdown('| a | b |\n| - | - |\n| 1 | 2 |');
  assert.doesNotMatch(table, /<table/);
  assert.match(table, /\| a \| b \|/);
  const code = markdown('```html\n<b>x</b>\n```\n\nand `y`');
  assert.doesNotMatch(code, /<pre|<code|<b>/);
  assert.match(code, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(code, /and y/);
});
