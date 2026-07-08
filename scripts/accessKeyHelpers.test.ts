import { strict as assert } from 'node:assert';
import { getSiteAccessLink, hashAccessKey } from '../supabase/functions/_shared/access_key';

const hash = await hashAccessKey('abc');
assert.equal(hash, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

assert.equal(
  getSiteAccessLink('https://executionr.app/', 'secret-key'),
  'https://executionr.app/k/secret-key',
);

assert.equal(
  getSiteAccessLink(undefined, 'secret-key'),
  'https://executionr.app/k/secret-key',
);

console.log('access key helper tests passed');
