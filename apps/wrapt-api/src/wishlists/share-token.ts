import { randomBytes } from 'node:crypto';

export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export function generateShareToken(): string {
  return randomBytes(16).toString('base64url');
}
