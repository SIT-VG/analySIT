import { readFile } from 'node:fs/promises'

/** Only messages authored here may be printed in public Actions logs. */
export class CollectorError extends Error {}

export function failRun(error: unknown): void {
  console.error(error instanceof CollectorError ? error.message : 'Collection failed. Check the input and output files.')
  process.exitCode = 1
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function parseHandle(input: unknown): string {
  if (!isRecord(input) || input.timezone !== 'Asia/Singapore' || typeof input.instagramHandle !== 'string') {
    throw new CollectorError('Set instagramHandle and use the Asia/Singapore timezone in the configuration.')
  }
  const raw = input.instagramHandle.trim()
  if (!raw) return ''
  const handle = raw.replace(/^@/, '')
  if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.]{0,29}$/.test(handle) || handle.endsWith('.') || handle.includes('..')) {
    throw new CollectorError('Enter a valid Instagram handle, without a profile URL.')
  }
  return handle.toLowerCase()
}

export async function readHandle(path: string): Promise<string> {
  let value: unknown
  try {
    value = JSON.parse(await readFile(path, 'utf8'))
  } catch {
    throw new CollectorError('Cannot read the configuration. Check the file path and JSON syntax.')
  }
  return parseHandle(value)
}

if (import.meta.main) {
  readHandle(process.argv[2] ?? '').then(handle => console.log(handle)).catch(failRun)
}
