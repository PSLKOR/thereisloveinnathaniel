import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const VERIFY_PLAINTEXT = 'DONGKWANG_NATHANAEL_VAULT_V1';
const ITERATIONS = 200000;

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      args[key] = val;
    }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv);
  const srcDir = args.src;
  const outDir = args.out || path.resolve('public/scores');
  const password = args.password || process.env.VAULT_PASSWORD;
  const firstPageOffset = Number(args.offset || 0); // e.g. 18 if idx_0001.jpg == p0019

  if (!srcDir || !password) {
    console.error(
      'Usage: node scripts/encrypt_scores.mjs --src <jpgDir> --out <outDir> --password <pass> [--offset 18]',
    );
    process.exit(1);
  }

  fs.mkdirSync(outDir, { recursive: true });

  // Clean existing .enc files in outDir
  for (const existing of fs.readdirSync(outDir)) {
    if (existing.endsWith('.enc') || existing === 'manifest.json') {
      fs.unlinkSync(path.join(outDir, existing));
    }
  }

  const salt = crypto.randomBytes(16);
  const key = crypto.pbkdf2Sync(
    Buffer.from(password, 'utf8'),
    salt,
    ITERATIONS,
    32,
    'sha256',
  );

  // Encrypt verification token
  const verifyIv = crypto.randomBytes(12);
  const verifyCipher = crypto.createCipheriv('aes-256-gcm', key, verifyIv);
  const verifyEnc = Buffer.concat([
    verifyCipher.update(Buffer.from(VERIFY_PLAINTEXT, 'utf8')),
    verifyCipher.final(),
    verifyCipher.getAuthTag(),
  ]);

  const files = fs
    .readdirSync(srcDir)
    .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
    .sort();

  let count = 0;
  let totalBytes = 0;
  let pageMin = Infinity;
  let pageMax = 0;

  for (const file of files) {
    const m = file.match(/(\d+)/);
    if (!m) continue;
    const rawNo = parseInt(m[1], 10);
    const pageNo = rawNo + firstPageOffset;
    if (pageNo < pageMin) pageMin = pageNo;
    if (pageNo > pageMax) pageMax = pageNo;

    const plainBuf = fs.readFileSync(path.join(srcDir, file));
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([
      iv,
      cipher.update(plainBuf),
      cipher.final(),
      cipher.getAuthTag(),
    ]);

    const outName = `p${String(pageNo).padStart(4, '0')}.enc`;
    fs.writeFileSync(path.join(outDir, outName), enc);
    count++;
    totalBytes += enc.length;
  }

  const manifest = {
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    saltB64: salt.toString('base64'),
    verifyIvB64: verifyIv.toString('base64'),
    verifyCipherB64: verifyEnc.toString('base64'),
    mimeType: 'image/jpeg',
    pageMin: Number.isFinite(pageMin) ? pageMin : 0,
    pageMax,
    totalPages: count,
    generatedAt: new Date().toISOString(),
  };

  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
  );

  console.log(
    `Encrypted ${count} pages (p.${manifest.pageMin}~p.${manifest.pageMax}), total ${(totalBytes / 1024 / 1024).toFixed(2)} MB -> ${outDir}`,
  );
}

main();
