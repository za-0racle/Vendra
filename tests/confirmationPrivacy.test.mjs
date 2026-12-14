import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanConfirmationUrl } from '../src/services/confirmationPrivacy.js';
test('confirmation URL removes references, tokens and query data before tracking', () => {
  const win = {
    location: new URL(
      'https://vendrahub.com/thank-you.html?email=private#order=VH123&tracking=secret',
    ),
  };
  win.history = {
    replaceState: (_state, _title, path) => {
      win.location = new URL(path, win.location.origin);
    },
  };
  assert.equal(cleanConfirmationUrl(win), true);
  assert.equal(win.location.href, 'https://vendrahub.com/thank-you.html');
});
test('tracking remains disabled when removing a private confirmation URL fails', () => {
  const win = {
    location: new URL('https://vendrahub.com/thank-you.html#tracking=secret'),
    history: {
      replaceState: () => {
        throw Error('blocked');
      },
    },
  };
  assert.equal(cleanConfirmationUrl(win), false);
  assert.equal(
    cleanConfirmationUrl({ location: new URL('https://vendrahub.com/track.html#token=secret') }),
    false,
  );
});
