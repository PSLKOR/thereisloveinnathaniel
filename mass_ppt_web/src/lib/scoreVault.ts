export interface ScoreVaultManifest {
  version: number;
  kdf: string;
  iterations: number;
  saltB64: string;
  verifyIvB64: string;
  verifyCipherB64: string;
  mimeType: string;
  pageMin: number;
  pageMax: number;
  totalPages: number;
  generatedAt: string;
  ordinaryPages?: Record<string, Record<string, number[]>>;
}

const VERIFY_PLAINTEXT = 'DONGKWANG_NATHANAEL_VAULT_V1';
// Legacy plaintext-JWK storage keys. They are only referenced so any key
// stored by an older build is purged; keys are never written there again.
const LEGACY_SESSION_KEY_STORAGE = 'dongkwang_ppt_vault_jwk_v1';
const LEGACY_LOCAL_KEY_STORAGE = 'dongkwang_ppt_vault_jwk_persist_v1';

function purgeLegacyStoredKey(): void {
  try {
    sessionStorage.removeItem(LEGACY_SESSION_KEY_STORAGE);
    localStorage.removeItem(LEGACY_LOCAL_KEY_STORAGE);
  } catch {
    // Ignore storage errors in strict privacy browsers.
  }
}

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function bufferToDataUrl(buf: ArrayBuffer, mimeType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([buf], { type: mimeType });
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

class EncryptedScoreVault {
  private manifest: ScoreVaultManifest | null = null;
  private cryptoKey: CryptoKey | null = null;
  private pageCache = new Map<number, string>();
  private inflight = new Map<number, Promise<string | null>>();

  get isUnlocked(): boolean {
    return this.cryptoKey !== null && this.manifest !== null;
  }

  get info(): ScoreVaultManifest | null {
    return this.manifest;
  }

  /**
   * Returns the manifest, or null only when it is intentionally absent
   * (HTTP 404: no vault deployed). Network errors, other HTTP statuses,
   * and malformed manifests throw so callers fail closed instead of
   * opening the app without the password gate.
   */
  async loadManifest(): Promise<ScoreVaultManifest | null> {
    if (this.manifest) return this.manifest;
    let res: Response;
    try {
      res = await fetch('./scores/manifest.json', { cache: 'no-cache' });
    } catch {
      throw new Error(
        '암호화된 악보 보관함 정보를 불러오지 못했습니다. 네트워크 상태를 확인한 뒤 다시 시도해 주세요.',
      );
    }
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(
        `암호화된 악보 보관함 정보를 불러오지 못했습니다 (HTTP ${res.status}). 잠시 후 다시 시도해 주세요.`,
      );
    }
    let parsed: unknown;
    try {
      parsed = await res.json();
    } catch {
      throw new Error(
        '암호화된 악보 보관함 정보가 손상되었습니다. 관리자에게 알려 주세요.',
      );
    }
    const m = parsed as Partial<ScoreVaultManifest> | null;
    if (
      !m ||
      typeof m.saltB64 !== 'string' ||
      typeof m.verifyIvB64 !== 'string' ||
      typeof m.verifyCipherB64 !== 'string' ||
      typeof m.iterations !== 'number' ||
      typeof m.totalPages !== 'number'
    ) {
      throw new Error(
        '암호화된 악보 보관함 정보가 손상되었습니다. 관리자에게 알려 주세요.',
      );
    }
    this.manifest = m as ScoreVaultManifest;
    return this.manifest;
  }

  private async verifyKey(key: CryptoKey, manifest: ScoreVaultManifest): Promise<boolean> {
    try {
      const iv = b64ToBytes(manifest.verifyIvB64);
      const cipher = b64ToBytes(manifest.verifyCipherB64);
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        cipher,
      );
      const text = new TextDecoder().decode(plainBuf);
      return text === VERIFY_PLAINTEXT;
    } catch {
      return false;
    }
  }

  /**
   * The decryption key is held only in memory (non-extractable), so it
   * cannot be restored after a reload. This purges any plaintext JWK left
   * by an older build and reports whether this page session is unlocked.
   */
  async tryRestoreSession(): Promise<boolean> {
    purgeLegacyStoredKey();
    return this.isUnlocked;
  }

  async unlockWithPassword(password: string): Promise<boolean> {
    const manifest = await this.loadManifest();
    if (!manifest) {
      throw new Error('암호화된 악보 보관함(manifest.json)을 찾을 수 없습니다.');
    }

    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveKey'],
    );

    const key = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: b64ToBytes(manifest.saltB64),
        iterations: manifest.iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      // Non-extractable: the key can never be exported (e.g. as JWK) and
      // lives only in this page's memory.
      false,
      ['decrypt'],
    );

    const ok = await this.verifyKey(key, manifest);
    if (!ok) return false;

    this.cryptoKey = key;
    this.pageCache.clear();
    // Never persist the key. Also purge any plaintext JWK an older build
    // may have left in web storage on this device.
    purgeLegacyStoredKey();

    return true;
  }

  lock(): void {
    this.cryptoKey = null;
    this.pageCache.clear();
    this.inflight.clear();
    purgeLegacyStoredKey();
  }

  async decryptPage(pageNumber: number): Promise<string | null> {
    if (!this.cryptoKey || !this.manifest) return null;
    if (pageNumber < this.manifest.pageMin || pageNumber > this.manifest.pageMax) {
      return null;
    }

    const cached = this.pageCache.get(pageNumber);
    if (cached) return cached;

    const existing = this.inflight.get(pageNumber);
    if (existing) return existing;

    const task = (async () => {
      try {
        const fileName = `p${String(pageNumber).padStart(4, '0')}.enc`;
        const res = await fetch(`./scores/${fileName}`);
        if (!res.ok) return null;
        const rawBuf = await res.arrayBuffer();
        if (rawBuf.byteLength < 28) return null;

        const iv = new Uint8Array(rawBuf, 0, 12);
        const ciphertext = new Uint8Array(rawBuf, 12);
        const plainBuf = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv },
          this.cryptoKey!,
          ciphertext,
        );
        const dataUrl = await bufferToDataUrl(
          plainBuf,
          this.manifest!.mimeType || 'image/jpeg',
        );
        this.pageCache.set(pageNumber, dataUrl);
        return dataUrl;
      } catch {
        return null;
      } finally {
        this.inflight.delete(pageNumber);
      }
    })();

    this.inflight.set(pageNumber, task);
    return task;
  }
}

export const scoreVault = new EncryptedScoreVault();
