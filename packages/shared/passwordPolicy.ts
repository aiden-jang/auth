export const minimumPasswordLength = 15;
const common = new Set([
  'correct horse battery staple',
  'correcthorsebatterystaple',
  'password123456789',
  'password12345678',
  'password1234567',
  'passwordpassword',
  'password1234567890',
  '123456789012345',
  '1234567890123456',
  '12345678901234567890',
  '12345678910111213',
  'qwertyuiopasdfghjkl',
  'qwertyuiopasdfgh',
  'qwertyuiop123456',
  'qwertyuiop12345',
  'qwerty123456789',
  'iloveyouforever',
  'iloveyou123456789',
  'letmeinletmein123',
  'changemechangeme',
  'thisismypassword',
  'thisisapassword',
  'administrator123',
  '1q2w3e4r5t6y7u8i9o0p',
  'abcdefghijklmnopqrstuvwxyz',
  'aidenjangaccounts',
  'aidenjangpassword',
]);

export function passwordIssue(password: string): string | null {
  const length = Array.from(password).length;
  if (length < minimumPasswordLength)
    return 'Use at least 15 characters. Try a few unrelated words.';
  if (length > 200) return 'Use 200 characters or fewer.';
  const key = password.normalize('NFKC').toLowerCase().trim();
  if (!key || common.has(key) || /^(.{1,10})\1+$/u.test(key))
    return 'That password is too common. Choose a different passphrase.';
  return null;
}
