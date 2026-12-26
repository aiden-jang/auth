import { afterEach, describe, expect, it, vi } from 'vitest';

describe('passkey support and device preference', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function load(stored: string | null, storageThrows = false) {
    vi.stubGlobal('window', {
      PublicKeyCredential: function () {},
      localStorage: {
        getItem: () => {
          if (storageThrows) throw new Error('private mode');
          return stored;
        },
        setItem: () => {
          if (storageThrows) throw new Error('private mode');
        },
      },
    });
    return import('../src/lib/passkeys');
  }

  it('offers the method without preferring it on a new device', async () => {
    const { passkeysSupported, passkeyUsedOnThisDevice } = await load(null);
    expect(passkeysSupported()).toBe(true);
    expect(passkeyUsedOnThisDevice()).toBe(false);
  });

  it('rejects a placeholder object in place of the WebAuthn constructor', async () => {
    const { passkeysSupported } = await load(null);
    vi.stubGlobal('window', { PublicKeyCredential: {} });
    expect(passkeysSupported()).toBe(false);
  });

  it('prefers passkeys once one has been added or used here', async () => {
    const { passkeyUsedOnThisDevice } = await load('1');
    expect(passkeyUsedOnThisDevice()).toBe(true);
  });

  it('stays quiet rather than throwing when storage is unavailable', async () => {
    const { passkeyUsedOnThisDevice, rememberPasskeyOnThisDevice } = await load(null, true);
    expect(passkeyUsedOnThisDevice()).toBe(false);
    expect(() => rememberPasskeyOnThisDevice()).not.toThrow();
  });

  it('treats any other stored value as no', async () => {
    const { passkeyUsedOnThisDevice } = await load('yes');
    expect(passkeyUsedOnThisDevice()).toBe(false);
  });
});
