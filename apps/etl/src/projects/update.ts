import type { Task, TaskMetadata } from './types.ts'
import { IProjectsRepository } from './repository.ts'
import { batchMap, sleep } from '../utils/index.ts'
import { IStorageFileSystem } from '../infrastructure/storage.ts'
import { projectsConvertToYamlResolver, projectsResolveFileName } from './resolvers.ts'
import type { IPeopleRepository } from '../people/repository.ts'
import { peopleConvertToYamlResolver } from '../people/resolvers.ts'
import { join } from 'node:path'
import { PEOPLE_DIR, PROJECTS_IDS_FILENAME, SLEEP_TIME } from '../utils/vars.ts'
import { err, ok, type ErrTypes } from '../utils/errors.ts'

export const projectsSyncIdFileUseCase = async ({
  customItemId,
  teamId,
  apiKey,
  apiUrl,
  projectsRepository,
  dir,
  storageModule
}: {
  customItemId: string
  apiKey: string
  apiUrl: string
  teamId: string
  dir: string
  projectsRepository: typeof IProjectsRepository
  storageModule: typeof IStorageFileSystem
}) => {
  const [active_tasks_errors, active_tasks] = await projectsRepository.listTasksByTeamId({
    apiKey,
    apiUrl,
    teamId,
    customItemId
  })
  if (active_tasks_errors !== null) {
    return err(active_tasks_errors)
  }
  const [archived_tasks_errors, archived_tasks] =
    await projectsRepository.listArchivedTasksByTeamId({
      apiKey,
      apiUrl,
      teamId,
      customItemId
    })
  if (archived_tasks_errors !== null) {
    return err(archived_tasks_errors)
  }
  let existing: { id: string }[] = []
  const [output_error, output] = storageModule.readFile({ dir, filename: PROJECTS_IDS_FILENAME })
  if (output_error !== null) {
    console.log(output_error.message)
  }
  if (output) {
    existing = JSON.parse(output.toString())
  }
  const ids = Array.from(
    new Set([
      ...existing.map((x) => x.id),
      ...active_tasks.map((task) => task.id),
      ...archived_tasks.map((task) => task.id)
    ])
  ).map((x) => ({
    id: x,
    title: [...active_tasks, ...archived_tasks].find((y) => y.id === x)?.name ?? undefined
  }))
  storageModule.writeFile({ dir, content: JSON.stringify(ids), filename: PROJECTS_IDS_FILENAME })
  return ok(null)
}

export const projectGenerateMarkdownFromIdsUseCase = async ({
  teamId,
  apiKey,
  apiUrl,
  projectsRepository,
  dir,
  storageModule
}: {
  teamId: string
  apiKey: string
  apiUrl: string
  projectsRepository: typeof IProjectsRepository
  dir: string
  storageModule: typeof IStorageFileSystem
}) => {
  const [file_errors, file] = storageModule.readFile({ dir, filename: PROJECTS_IDS_FILENAME })
  if (file_errors !== null) {
    return err(file_errors)
  }
  let projects: { id: string }[] = []
  if (file) {
    projects = JSON.parse(file.toString())
  }
  const batchedTasks = batchMap(projects, 50)
  let batchCount = 0
  let results: (Task | null)[] = []
  for (const batch of batchedTasks) {
    console.log(`Fetching tasks of batch ${batchCount + 1} of ${batchedTasks.length}`)
    const { data, errors } = await Promise.all(
      batch.map(({ id }) => projectsRepository.getTaskById({ apiKey, apiUrl, id }))
    ).then((res) =>
      res.reduce(
        (acc, [error, data]) => {
          if (error !== null) {
            acc.errors.push(error)
            return acc
          }
          acc.data.push(data)
          return acc
        },
        { data: [], errors: [] } as { data: Task[]; errors: ErrTypes[] }
      )
    )
    if (errors.length > 0) {
      return err(errors[0])
    }
    results = [...results, ...data]
    await sleep(SLEEP_TIME)
    batchCount++
  }
  const [space_errors, space] = await projectsRepository.getSpaceByTeamId({
    teamId,
    apiKey,
    apiUrl
  })
  if (space_errors !== null) {
    return err(space_errors)
  }
  const { parsed, parsed_errors } = await Promise.all(
    results
      .filter((x) => x !== null)
      .map((project) =>
        projectsConvertToYamlResolver({
          project,
          spaces: space.spaces,
          outputPath: dir,
          projectsRepository
        })
      )
  ).then((res) =>
    res.reduce(
      (acc, [error, data]) => {
        if (error !== null) {
          acc.parsed_errors.push(error)
          return acc
        }
        if (data) acc.parsed.push(data)
        return acc
      },
      { parsed: [], parsed_errors: [] } as {
        parsed: { metadata: TaskMetadata; content: string | null }[]
        parsed_errors: ErrTypes[]
      }
    )
  )
  if (parsed_errors.length > 0) {
    return err(parsed_errors[0])
  }

  const written = parsed
    .filter((data) => data !== null)
    .map(({ metadata, content }) => {
      const result = projectsResolveFileName({
        dir,
        metadata
      })
      if (result) {
        storageModule.writeFile({
          content: content ?? '',
          dir: result.output,
          filename: result.filename
        })
      }
      return {
        content,
        metadata
      }
    })
  return ok(written)
}

export const projectGenerateMarkdownActiveProjectsUseCase = async ({
  apiKey,
  apiUrl,
  teamId,
  dir,
  customItemId,
  projectsRepository,
  storageModule
}: {
  customItemId: string
  apiKey: string
  apiUrl: string
  teamId: string
  projectsRepository: typeof IProjectsRepository
  dir: string
  storageModule: typeof IStorageFileSystem
}) => {
  console.log(`Fetching task data for item ${customItemId}...`)
  const [tasks_errors, tasks] = await projectsRepository.listTasksByTeamId({
    apiKey,
    apiUrl,
    teamId,
    customItemId
  })
  if (tasks_errors !== null) {
    return err(tasks_errors)
  }
  console.log(`Fetching space data...`)
  const [spaces_errors, spaces] = await projectsRepository.getSpaceByTeamId({
    apiKey,
    apiUrl,
    teamId
  })
  if (spaces_errors !== null) {
    return err(spaces_errors)
  }

  const { parsed, parsed_errors } = await Promise.all(
    tasks
      .filter((x) => x !== null)
      .map((project) =>
        projectsConvertToYamlResolver({
          project,
          spaces: spaces.spaces,
          outputPath: dir,
          projectsRepository
        })
      )
  ).then((res) =>
    res.reduce(
      (acc, [error, data]) => {
        if (error !== null) {
          acc.parsed_errors.push(error)
          return acc
        }
        if (data) acc.parsed.push(data)
        return acc
      },
      { parsed: [], parsed_errors: [] } as {
        parsed: { metadata: TaskMetadata; content: string | null }[]
        parsed_errors: ErrTypes[]
      }
    )
  )
  if (parsed_errors.length > 0) {
    return err(parsed_errors[0])
  }
  const written = parsed
    .filter((data) => data !== null)
    .map(({ metadata, content }) => {
      const result = projectsResolveFileName({
        dir,
        metadata
      })
      if (result)
        storageModule.writeFile({
          content: content ?? '',
          dir: result.output,
          filename: result.filename
        })
      return {
        content,
        metadata
      }
    })
  return ok(written)
}

export const projectGenerateMarkdownArchivedProjectsUseCase = async ({
  customItemId,
  teamId,
  apiKey,
  apiUrl,
  projectsRepository,
  dir,
  storageModule
}: {
  customItemId: string
  apiKey: string
  apiUrl: string
  teamId: string
  projectsRepository: typeof IProjectsRepository
  dir: string
  storageModule: typeof IStorageFileSystem
}) => {
  console.log(`Fetching task data for item ${customItemId}...`)
  const [tasks_errors, tasks] = await projectsRepository.listArchivedTasksByTeamId({
    apiKey,
    apiUrl,
    teamId,
    customItemId
  })
  if (tasks_errors !== null) {
    return err(tasks_errors)
  }
  console.log(`Fetching space data...`)
  const [spaces_errors, spaces] = await projectsRepository.getSpaceByTeamId({
    apiKey,
    apiUrl,
    teamId
  })
  if (spaces_errors !== null) {
    return err(spaces_errors)
  }
  const { parsed, parsed_errors } = await Promise.all(
    tasks
      .filter((x) => x !== null)
      .map((project) =>
        projectsConvertToYamlResolver({
          project,
          spaces: spaces.spaces,
          outputPath: dir,
          projectsRepository
        })
      )
  ).then((res) =>
    res.reduce(
      (acc, [error, data]) => {
        if (error !== null) {
          acc.parsed_errors.push(error)
          return acc
        }
        if (data) acc.parsed.push(data)
        return acc
      },
      { parsed: [], parsed_errors: [] } as {
        parsed: { metadata: TaskMetadata; content: string | null }[]
        parsed_errors: ErrTypes[]
      }
    )
  )
  if (parsed_errors.length > 0) {
    return err(parsed_errors[0])
  }
  const written = parsed
    .filter((data) => data !== null)
    .map(({ metadata, content }) => {
      const result = projectsResolveFileName({
        dir,
        metadata
      })
      if (result) {
        storageModule.writeFile({
          content: content ?? '',
          dir: result.output,
          filename: result.filename
        })
      }
      return {
        content,
        metadata
      }
    })
  return ok(written)
}

export const projectGeneratePeopleFromDirUseCase = async ({
  projectsRepository,
  dir,
  storageModule,
  peopleModule
}: {
  projectsRepository: typeof IProjectsRepository
  dir: string
  storageModule: typeof IStorageFileSystem
  peopleModule: typeof IPeopleRepository
}) => {
  const [tasks_errors, tasks] = projectsRepository.getTasksFromDir({ dir: join(dir, 'projects') })
  if (tasks_errors !== null) {
    return err(tasks_errors)
  }
  const allMembers: Record<
    string,
    {
      name: string
      projects: {
        project: Record<string, unknown>
        member: { roleName: string; inOrganisation: { name: string; slug: string } | null }
      }[]
    }
  > = {}
  const [people_errors, people] = peopleModule.listFiles({ dir })
  if (people_errors !== null) {
    return err(people_errors)
  }
  const existingSlugs = new Set(people)

  for (const { metadata } of tasks) {
    const project = {
      name: metadata.name || metadata.title,
      alternateName: metadata.alternateName || null,
      slug: metadata.slug,
      foundingDate: metadata.foundingDate || null,
      dissolutionDate: metadata.dissolutionDate || null,
      departments: metadata.departments || []
    }
    for (const member of metadata.members ?? []) {
      const slug = member.slug
      // if no member slug skip
      if (!slug) continue
      // if none append empty values
      if (!allMembers[slug]) {
        allMembers[slug] = { name: (member.name || '').trim(), projects: [] }
      }
      allMembers[slug].projects.push({
        project,
        member: {
          roleName: member.roleName,
          inOrganisation: member.inOrganisation || null
        }
      })
    }
  }

  const missingSlugs = Object.keys(allMembers)
    // if keys is not in existing aka if theres no file for this member
    .filter((slug) => !existingSlugs.has(slug))
    // if there is no allow list or if slug is in allow list
    // .filter((slug) => !allowlist || allowlist.has(slug))
    .sort()
  if (!missingSlugs.length) {
    console.log('No missing people found.')
    return ok([])
  }

  console.log(`Found ${missingSlugs.length} missing people:\n`)

  for (const slug of missingSlugs) {
    const person = allMembers[slug]
    // to keep track if member's org's slug and role has been looped
    const seen = new Set()
    const memberOf = []
    for (const p of person.projects) {
      const org = p.member.inOrganisation
        ? { name: p.member.inOrganisation.name, slug: p.member.inOrganisation.slug }
        : // NOTE: assuming if there is no inOrganisation name then it is a kdl member
          { name: "King's Digital Lab", slug: 'kdl' }

      const key = `${org.slug}|${p.member.roleName}`

      if (!seen.has(key)) {
        seen.add(key)
        memberOf.push({
          startDate: null,
          endDate: null,
          organisation: org,
          roleName: p.member.roleName
        })
      }
    }
    // for person md file
    const [content_errors, content] = await peopleConvertToYamlResolver({
      person: {
        title: person.name,
        slug: slug,
        jobTitle: null,
        memberOf
      }
    })
    if (content_errors !== null) {
      return err(content_errors)
    }
    storageModule.writeFile({ content, dir: join(dir, PEOPLE_DIR), filename: `${slug}.md` })
  }
  return ok(missingSlugs)
}
