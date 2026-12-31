import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";

/** What `main/data` has. See its NOTICE.md. */
export async function readData<T>(dir: string, name: string): Promise<T> {
  const packed = await fs.readFile(path.join(dir, `${name}.json.gz`));
  return JSON.parse((await promisify(gunzip)(packed)).toString()) as T;
}

export function decode(base64: string): Uint8Array {
  return new Uint8Array(Buffer.from(base64, "base64"));
}
