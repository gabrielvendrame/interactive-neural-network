import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const SOURCE = 'https://storage.googleapis.com/cvdf-datasets/mnist/';
const TARGET = new URL('../data/mnist/', import.meta.url);
const MD5 = {
  'train-images-idx3-ubyte.gz': 'f68b3c2dcbeaaa9fbdd348bbdeb94873',
  'train-labels-idx1-ubyte.gz': 'd53e105ee54ea40749a09fcbcd1e9432',
  't10k-images-idx3-ubyte.gz': '9fb629c4189551a2d022fa330f9573f3',
  't10k-labels-idx1-ubyte.gz': 'ec29112dd5afa0611ce80d1b7f02629c',
};

const isValid = (body, md5) => createHash('md5').update(body).digest('hex') === md5;

await mkdir(TARGET, { recursive: true });
for (const [name, md5] of Object.entries(MD5)) {
  const file = new URL(name, TARGET);
  const existing = await readFile(file).catch(() => null);
  if (existing && isValid(existing, md5)) {
    console.log(`${name}: già presente`);
    continue;
  }
  const response = await fetch(SOURCE + name);
  if (!response.ok) throw new Error(`${name}: errore ${response.status}`);
  const body = Buffer.from(await response.arrayBuffer());
  if (!isValid(body, md5)) throw new Error(`${name}: il file ricevuto è diverso da quello atteso`);
  await writeFile(file, body);
  console.log(`${name}: scaricato (${(body.length / 1e6).toFixed(1)} MB)`);
}
