// npm test: esbuild bundles each test with the TypeScript it imports, then node --test runs it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as p from '../src/shared/paths.ts';

test('joins with the folder\'s own separator', () => {
  assert.equal(p.join('C:\\Shows\\Storm', 'audio/rain.wav'), 'C:\\Shows\\Storm\\audio\\rain.wav');
  assert.equal(p.join('/home/me/Shows/Storm', 'audio\\rain.wav'), '/home/me/Shows/Storm/audio/rain.wav');
  assert.equal(p.join('\\\\server\\share', 'a.wav'), '\\\\server\\share\\a.wav');
  assert.equal(p.join('/home/me/', 'a.wav'), '/home/me/a.wav');
  assert.equal(p.join('C:\\', 'a.wav'), 'C:\\a.wav');
  assert.equal(p.join('/x', '/abs/a.wav'), '/abs/a.wav');
  assert.equal(p.join('/x', 'D:\\a.wav'), 'D:\\a.wav');
  assert.equal(p.join('', 'a.wav'), 'a.wav');
});

test('names and folders on either system', () => {
  assert.equal(p.basename('C:\\a\\b.wav'), 'b.wav');
  assert.equal(p.basename('/a/b.wav'), 'b.wav');
  assert.equal(p.stem('/a/b.c.wav'), 'b.c');
  assert.equal(p.dirname('C:\\a\\b.wav'), 'C:\\a');
  assert.equal(p.dirname('C:\\b.wav'), 'C:\\');
  assert.equal(p.dirname('/b.wav'), '/');
  assert.equal(p.dirname('/a/b.wav'), '/a');
  assert.equal(p.dirname('b.wav'), '');
});

test('absolute paths', () => {
  for (const a of ['C:\\a', 'c:/a', '/a', '\\\\srv\\s']) assert.ok(p.isAbsolute(a), a);
  for (const r of ['a', 'audio/a.wav', 'audio\\a.wav']) assert.ok(!p.isAbsolute(r), r);
});

test('inside a folder', () => {
  assert.equal(p.relativeInside('C:\\Shows\\Storm', 'c:\\shows\\storm\\audio\\Rain.wav'), 'audio/Rain.wav');
  assert.equal(p.relativeInside('/home/me/Storm', '/home/me/Storm/audio/rain.wav'), 'audio/rain.wav');
  assert.equal(p.relativeInside('/home/me/Storm', '/home/me/storm/audio/rain.wav'), null);
  assert.equal(p.relativeInside('/home/me/Storm', '/home/me/Stormy/rain.wav'), null);
  assert.equal(p.relativeInside('/home/me/Storm', '/home/me/Storm'), null);
});

test('safe names', () => {
  assert.equal(p.safeName('Act 1: Storm?'), 'Act 1_ Storm_');
  assert.ok(p.BAD_NAME.test('a/b'));
  assert.ok(!p.BAD_NAME.test('Act 1 Storm'));
});
