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
const SESSION_KEY_STORAGE = 'dongkwang_ppt_vault_jwk_v1';
const LOCAL_KEY_STORAGE = 'dongkwang_ppt_vault_jwk_persist_v1';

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

  async loadManifest(): Promise<ScoreVaultManifest | null> {
    if (this.manifest) return this.manifest;
    try {
      const res = await fetch('./scores/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return null;
      this.manifest = (await res.json()) as ScoreVaultManifest;
      return this.manifest;
    } catch {
      return null;
    }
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

  async tryRestoreSession(): Promise<boolean> {
    const manifest = await this.loadManifest();
    if (!manifest) return false;

    const raw =
      sessionStorage.getItem(SESSION_KEY_STORAGE) ||
      localStorage.getItem(LOCAL_KEY_STORAGE);
    if (!raw) return false;

    try {
      const jwk = JSON.parse(raw) as JsonWebKey;
      const key = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'AES-GCM', length: 256 },
        true,
        ['decrypt'],
      );
      const ok = await this.verifyKey(key, manifest);
      if (ok) {
        this.cryptoKey = key;
        return true;
      }
    } catch {
      // Stale or rotated password — clear stored key
    }
    this.lock();
    return false;
  }

  async unlockWithPassword(
    password: string,
    rememberDevice: boolean,
  ): Promise<boolean> {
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
      true,
      ['decrypt'],
    );

    const ok = await this.verifyKey(key, manifest);
    if (!ok) return false;

    this.cryptoKey = key;
    this.pageCache.clear();

    try {
      const jwk = await crypto.subtle.exportKey('jwk', key);
      const serialized = JSON.stringify(jwk);
      sessionStorage.setItem(SESSION_KEY_STORAGE, serialized);
      if (rememberDevice) {
        localStorage.setItem(LOCAL_KEY_STORAGE, serialized);
      } else {
        localStorage.removeItem(LOCAL_KEY_STORAGE);
      }
    } catch {
      // Ignore storage errors in strict privacy browsers
    }

    return true;
  }

  lock(): void {
    this.cryptoKey = null;
    this.pageCache.clear();
    this.inflight.clear();
    try {
      sessionStorage.removeItem(SESSION_KEY_STORAGE);
      localStorage.removeItem(LOCAL_KEY_STORAGE);
    } catch {
      // ignore
    }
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
