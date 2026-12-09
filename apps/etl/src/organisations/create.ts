import { join } from 'node:path'
import type { IStorageFileSystem } from '../infrastructure/storage.ts'
import { slugify } from '../utils/index.ts'
import { ORGANISATIONS_DIR } from '../utils/vars.ts'
import type { IOrganisationsRepository } from './repository.ts'
import { organisationsConvertToYamlResolver } from './resolvers.ts'
import { err, ok, type ErrTypes } from '../utils/errors.ts'
import type { OrganisationMetadata } from '../projects/types.ts'

export const organisationCreateOrganisationsUseCase = async ({
  dir,
  names,
  tag,
  storageModule,
  organisationsRepository
}: {
  dir: string
  names: string[]
  tag: 'organisations' | 'departments'
  storageModule: typeof IStorageFileSystem
  organisationsRepository: typeof IOrganisationsRepository
}) => {
  const orgDir = join(dir, ORGANISATIONS_DIR)
  const [existing_organisations_errors, existing_organisations] =
    organisationsRepository.readOrganisations({ dir })
  if (existing_organisations_errors != null) {
    return err(existing_organisations_errors)
  }
  const slugged = existing_organisations.map((org) => ({ slug: org?.metadata.slug, ...org }))
  const { created, errors } = await Promise.all(
    names
      // skip writing `External`
      .filter((name) => name.toLowerCase() !== 'external')
      .map((name) => {
        const slug = slugify(name)
        const tags = Array.from(
          new Set([...(slugged.find((x) => x.slug === slug)?.metadata?.tags ?? []), tag])
        )
        const existing_org = slugged.find((x) => x.slug === slug)
        return organisationsConvertToYamlResolver({
          name,
          tags,
          parent_organisation: existing_org?.metadata?.parentOrganisation ?? null,
          urls: existing_org?.metadata?.urls ?? [],
          alternate_name: existing_org?.metadata?.alternateName ?? null,
          sub_organisations: existing_org?.metadata?.subOrganisations ?? [],
          content: existing_org?.content
        }).then(([error, data]) => {
          if (error != null) {
            return err(error)
          }
          storageModule.writeFile({ dir: orgDir, content: data.content, filename: `${slug}.md` })
          return ok({
            ...data
          })
        })
      })
  ).then((res) =>
    res.reduce(
      (acc, [error, data]) => {
        if (error != null) {
          acc.errors.push(error)
          return acc
        }
        acc.created.push(data)
        return acc
      },
      { created: [], errors: [] } as {
        created: { content: string; metadata: OrganisationMetadata }[]
        errors: ErrTypes[]
      }
    )
  )
  if (errors.length > 0) {
    return err(errors[0])
  }
  return ok(created)
}
