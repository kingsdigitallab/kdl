import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import yaml from 'yaml'
import { join } from 'node:path'
import { err, ok, type ErrTypes } from '../utils/errors.ts'
import type { OrganisationMetadata } from '../projects/types.ts'

export const IOrganisationsRepository = {
  readOrganisations: ({ dir }: { dir: string }) => {
    const fundersDir = join(dir, 'about/organisations')
    if (!existsSync(fundersDir)) {
      return err({ reason: 'Filesystem error', message: `Couldn't read dir ${fundersDir}` })
    }
    const existingFiles = readdirSync(fundersDir)
    const { data, errors } = existingFiles
      .filter((filename) => filename.endsWith('.md'))
      .reduce(
        (acc, file) => {
          const content = readFileSync(join(fundersDir, file), 'utf8')
          const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
          if (!match) {
            acc.errors.push({
              reason: 'Invalid Data',
              message: `File ${file} doesn't contain valid markdown data`
            })
            return acc
          }
          acc.data.push({
            content: content,
            metadata: yaml.parse(match[1]) as OrganisationMetadata
          })
          return acc
        },
        { data: [], errors: [] } as {
          data: { content: string; metadata: OrganisationMetadata }[]
          errors: ErrTypes[]
        }
      )
    if (errors.length > 0) {
      return err(errors[0])
    }
    return ok(data)
  },
  writeFile: ({ dir, filename, content }: { dir: string; filename: string; content: string }) => {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    writeFileSync(join(dir, filename), content)
    return ok({
      message: 'ok'
    })
  }
}

export const getOrganisationRepository = () => IOrganisationsRepository
