import { describe, expect, it } from 'vitest';
import { accountSearchMeta } from './search-policy';

describe('Search visibility boundaries', () => {
  it('keeps the private student profile out of search results', () => {
    expect(accountSearchMeta('/profile')).toEqual([{ name: 'robots', content: 'noindex, follow' }]);
  });
  it('keeps the admin workspace out of search results', () => {
    expect(accountSearchMeta('/admin/dashboard')).toEqual([{ name: 'robots', content: 'noindex, follow' }]);
  });
  it('does not hide the public brand homepage', () => {
    expect(accountSearchMeta('/')).toEqual([]);
  });
  it('does not hide public college profiles', () => {
    expect(accountSearchMeta('/colleges/example')).toEqual([]);
  });
});