// A small site used by the tests: one page with every kind of field, one product, and a folder of posts.
import { choice, date, defineSite, email, group, image, lines, link, richText, text, toggle, video } from '../../src/index.mjs';

export default defineSite({
  editor: { repo: 'owner/site', loginUrl: 'https://login.example.workers.dev/t/site' },
  groups: { pages: 'Website content', products: 'Products' },
  files: [
    {
      name: 'home',
      label: 'Home page',
      path: 'content/home.json',
      fields: [
        text('title', 'Title'),
        text('banner', 'Banner', { tokens: ['shipDate'], description: 'Write {shipDate} for the date.' }),
        lines('intro', 'Introduction'),
        richText('terms', 'Terms'),
        link('more', 'Read more link'),
        email('contact', 'Contact email'),
        image('photo', 'Photo'),
        video('clip', 'Clip', { optional: true }),
        choice('mood', 'Mood', [{ value: 'calm', label: 'Calm' }, { value: 'bold', label: 'Bold' }]),
        toggle('featured', 'Featured'),
        text('tags', 'Tags', { list: { min: 0, max: 3 }, itemLabel: 'Tag' }),
        group('faq', 'Questions', [text('question', 'Question'), lines('answer', 'Answer')], { list: { min: 1, max: 5 }, itemLabel: 'Question', summary: 'question' }),
      ],
    },
    { name: 'product-one', label: 'Product one', path: 'content/products/one.json', group: 'products', fields: [text('name', 'Name'), image('image', 'Picture')] },
  ],
  folders: [
    {
      name: 'posts',
      label: 'Blog posts',
      itemLabel: 'Post',
      path: 'content/posts',
      sort: { field: 'date', newestFirst: true },
      fields: [
        text('title', 'Title'),
        date('date', 'Date'),
        lines('summary', 'Summary'),
        richText('body', 'Post'),
        image('picture', 'Picture', { optional: true }),
        toggle('published', 'Show on the site'),
      ],
    },
  ],
});
