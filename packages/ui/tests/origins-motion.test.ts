import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { platformOrigins } from '../../types/src/origins.ts';

test('platform origins share one base domain and keep identity on /id', () => {
  const xyz = platformOrigins('chth.xyz');
  assert.equal(xyz.app, 'https://chth.xyz');
  assert.equal(xyz.ad, 'https://ad.chth.xyz');
  assert.equal(xyz.id, 'https://chth.xyz/id');
  assert.equal(xyz.adServe, 'https://ad.chth.xyz/serve');

  const app = platformOrigins('https://chth.app/');
  assert.equal(app.app, 'https://chth.app');
  assert.equal(app.ad, 'https://ad.chth.app');
  assert.equal(app.id, 'https://chth.app/id');
});

test('styles.css imports unified motion and marketing layers', () => {
  const styles = readFileSync(new URL('../src/styles/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /@import "\.\/motion\.css"/);
  assert.match(styles, /@import "\.\/marketing\.css"/);
  const motion = readFileSync(new URL('../src/styles/motion.css', import.meta.url), 'utf8');
  assert.match(motion, /prefers-reduced-motion/);
  assert.match(motion, /data-motion="reduced"/);
  assert.match(motion, /--chth-dur-fast/);
});
