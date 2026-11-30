import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkArchitectureBoundaries,
  findForbiddenImports,
} from '../scripts/check-architecture.mjs';

test('domain layers do not import frameworks, infrastructure, or outer layers', async () => {
  assert.deepEqual(await checkArchitectureBoundaries(), []);
});

test('architecture rule detects forbidden framework and outer-layer imports', () => {
  const source = `
    import { Module } from '@nestjs/common';
    export { UserRepository } from '../infrastructure/user.repository';
    const client = import('redis');
  `;

  assert.deepEqual(findForbiddenImports(source), [
    '@nestjs/common',
    '../infrastructure/user.repository',
    'redis',
  ]);
});
