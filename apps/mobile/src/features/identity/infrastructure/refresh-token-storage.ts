import * as SecureStore from 'expo-secure-store';

const REFRESH_TOKEN_KEY = 'barrioball.refresh-token';

export async function storeRefreshToken(token: string): Promise<void> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new TypeError('Refresh token has an invalid format.');
  }
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export function readRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export function clearRefreshToken(): Promise<void> {
  return SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
}
