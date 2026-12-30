import { generateTempPassword, isCommonPassword, isStrongPassword } from '../passwords';

describe('password policy', () => {
  it('requires 8+ characters with upper, lower and a digit', () => {
    expect(isStrongPassword('Demo@1234')).toBe(true);
    expect(isStrongPassword('Abcdefg1')).toBe(true);
    expect(isStrongPassword('abcdefg1')).toBe(false);
    expect(isStrongPassword('ABCDEFG1')).toBe(false);
    expect(isStrongPassword('Abcdefgh')).toBe(false);
    expect(isStrongPassword('Ab1')).toBe(false);
  });

  it('recognises passwords that are guessed first, whatever the case and symbols', () => {
    for (const pw of ['Password@123', 'Welcome1', 'Admin@1234', 'Demo@1234']) expect(isCommonPassword(pw)).toBe(true);
    expect(isCommonPassword('Monsoon-Kettle-47')).toBe(false);
  });

  it('generates temporary passwords that satisfy the policy', () => {
    for (let i = 0; i < 50; i++) expect(isStrongPassword(generateTempPassword())).toBe(true);
  });
});
