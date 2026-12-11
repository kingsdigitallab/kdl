import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  renameSync
} from 'node:fs'
import { join } from 'node:path'
import { err, ok } from '../utils/errors.ts'

export const IStorageFileSystem = {
  readFile: ({ dir, filename }: { dir: string; filename: string }) => {
    const file = join(dir, filename)
    if (existsSync(file)) {
      return ok(readFileSync(file))
    }
    return err({ reason: 'Filesystem error', message: `File doesn't exist` })
  },
  listFiles: ({ dir }: { dir: string }) => {
    if (existsSync(dir)) {
      return ok(readdirSync(dir))
    }
    return err({ reason: 'Filesystem error', message: `Directory doesn't exist` })
  },
  writeFile: ({ dir, filename, content }: { dir: string; filename: string; content: string }) => {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    writeFileSync(join(dir, filename), content)
    return ok({ message: `File written` })
  },
  renameFile: ({ from, to }: { from: string; to: string }) => {
    renameSync(from, to)
    return ok({ message: `File renamed` })
  }
}

export const getStorageModule = () => IStorageFileSystem
