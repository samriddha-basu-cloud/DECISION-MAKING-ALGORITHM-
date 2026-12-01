import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkName, checkInstitute, checkEmail, checkPassword, checkConfirm, passwordStrength } from '../js/shared/validate.js';

test('name checks', () => {
  assert.equal(checkName(''), 'Please enter your name.');
  assert.equal(checkName('A'), 'Name must be at least 2 characters.');
  assert.equal(checkName('José María O\'Neil-Smith'), '');
  assert.equal(checkName('रवि कुमार'), '');
  assert.match(checkName('Bob123'), /only letters/);
  assert.match(checkName('x'.repeat(81)), /at most 80/);
});

test('institute checks', () => {
  assert.equal(checkInstitute(''), 'Please enter your institute.');
  assert.equal(checkInstitute('IIT Kharagpur'), '');
  assert.match(checkInstitute('12345'), /letters/);
  assert.match(checkInstitute('<script>'), /not allowed/);
});

test('email checks', () => {
  assert.equal(checkEmail('name@uni.ac.in'), '');
  assert.equal(checkEmail('  Name@Example.COM '), '');
  for (const bad of ['', 'a@b', 'a@b.', 'a b@c.com', 'a@@b.com', 'a..b@c.com', '@c.com']) assert.notEqual(checkEmail(bad), '', bad);
});

test('password checks', () => {
  assert.equal(checkPassword('Matrix2024'), '');
  assert.match(checkPassword('short1'), /at least 8/);
  assert.match(checkPassword('onlyletters'), /letter and one number/);
  assert.match(checkPassword(' padded123'), /space/);
  assert.equal(checkPassword('anything', { forSignIn: true }), '');
  assert.equal(checkConfirm('abc', 'abd'), 'Passwords do not match.');
  assert.ok(passwordStrength('Matrix2024!x') >= 3);
});
