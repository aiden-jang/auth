import { describe, expect, it } from 'vitest';
import { relyingParty } from './passkeys.js';

describe('relying party', () => {
  it.each([
    [undefined, 'https://accounts.aidenjang.com', 'aidenjang.com'],
    ['https://accounts.aidenjang.com', 'https://accounts.aidenjang.com', 'aidenjang.com'],
    ['https://aidenjang.com', 'https://aidenjang.com', 'aidenjang.com'],
    ['http://localhost:34110', 'http://localhost:34110', 'localhost'],
    ['https://other.example.co.uk/path', 'https://other.example.co.uk', 'other.example.co.uk'],
  ])('binds to the configured origin and stable RP ID for %s', (configured, origin, id) => {
    expect(relyingParty(configured)).toEqual({ id, origin, name: 'aidenjang' });
  });
});
