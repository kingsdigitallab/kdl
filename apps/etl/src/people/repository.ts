import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ok } from '../utils/errors.ts'
import { PEOPLE_DIR } from '../utils/vars.ts'

export const IPeopleRepository = {
  listFiles: ({ dir }: { dir: string }) => {
    const _dir = join(dir, PEOPLE_DIR)
    if (!existsSync(_dir)) {
      return ok([])
      // return err({ reason: 'Filesystem error', message: `Dir ${_dir} does not exist` })
    }
    return ok(
      readdirSync(_dir)
        .map((file) => (file.endsWith('.md') ? file.replace(/\.md$/, '') : null))
        .filter((file) => file !== null)
    )
  }
}

export const getPeopleRepository = () => IPeopleRepository
