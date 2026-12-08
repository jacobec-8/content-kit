// Owner-written text is plain text: it is escaped, then the two bits of formatting an owner can type
// (a line break, and *stars* for italics) are turned into markup, in HTML and in React alike.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { esc, fill, rich } from '../src/format.mjs';
import { Rich } from '../src/react.mjs';
import { toYaml } from '../src/yaml.mjs';

const react = (text) => renderToStaticMarkup(createElement('p', null, createElement(Rich, { text })));

test('typed markup can never become HTML', () => {
  assert.equal(esc(`<a href="x">Tom's & Co</a>`), '&lt;a href=&quot;x&quot;&gt;Tom&#39;s &amp; Co&lt;/a&gt;');
  assert.equal(rich('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(react('<script>alert(1)</script> & more'), '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; more</p>');
});

test('line breaks and *whole starred words* are the only formatting, the same in HTML and React', () => {
  const cases = [
    ['Less complication.\nMore *care.*', 'Less complication.<br>More <em>care.</em>'],
    ['One\r\nTwo', 'One<br>Two'],
    ['So *very* soft, *truly*.', 'So <em>very</em> soft, <em>truly</em>.'],
    ['5 * 3 = 15', '5 * 3 = 15'],
    ['2 * 3 * 4', '2 * 3 * 4'],
    ['a*b*c', 'a*b*c'],
    ['Sale price* (see terms*)', 'Sale price* (see terms*)'],
  ];
  for (const [typed, html] of cases) {
    assert.equal(rich(typed), html, typed);
    assert.equal(react(typed), `<p>${html.replaceAll('<br>', '<br/>')}</p>`, `React: ${typed}`);
  }
  assert.equal(rich('*<i>x</i>*'), '<em>&lt;i&gt;x&lt;/i&gt;</em>');
  assert.equal(react(undefined), '<p></p>');
});

test('fill() replaces known {tokens} and leaves everything else as typed', () => {
  assert.equal(fill('Ships {shipDate} · {other}', { shipDate: 'May 1' }), 'Ships May 1 · {other}');
});

test('toYaml writes a list that mixes plain values and maps one item per line', () => {
  assert.equal(toYaml({ sort: [{ field: 'date', order: 'desc' }, 'title', 3] }), ['sort:', '  - field: "date"', '    order: "desc"', '  - "title"', '  - 3', ''].join('\n'));
});

test('toYaml writes nested maps and lists with every string quoted', () => {
  const yaml = toYaml({ media: { input: 'public/x', list: ['jpg', 'png'], none: [] }, content: [{ name: 'a: b', on: true, list: { min: 1 }, pattern: { regex: '^\\S*$' } }] });
  assert.equal(yaml, ['media:', '  input: "public/x"', '  list: ["jpg", "png"]', '  none: []', 'content:', '  - name: "a: b"', '    on: true', '    list:', '      min: 1', '    pattern:', '      regex: "^\\\\S*$"', ''].join('\n'));
});

test('toYaml refuses a list item it cannot write, instead of writing it wrongly', () => {
  assert.throws(() => toYaml({ a: [{}, 'x'] }), /toYaml: a list item must be a plain value or a map with at least one key/);
  assert.throws(() => toYaml({ a: [['p', 'q']] }), /toYaml: a list item must be/);
  assert.throws(() => toYaml({ a: Number.NaN }), /toYaml: cannot write NaN/);
  assert.throws(() => toYaml({ a: undefined }), /toYaml: cannot write undefined/);
});
