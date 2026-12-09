import { IStorageFileSystem } from '../infrastructure/storage.ts'
import { err, ok, type ErrTypes } from '../utils/errors.ts'
import { batchMap, sleep } from '../utils/index.ts'
import { PROJECTS_IDS_FILENAME, SLEEP_TIME } from '../utils/vars.ts'
import { IProjectsRepository } from './repository.ts'
import type { Task, TaskMetadata } from './types.ts'

export const projectListActiveProjectsUseCase = async ({
  apiKey,
  apiUrl,
  teamId,
  customItemId,
  projectsRepository
}: {
  customItemId: string
  apiKey: string
  apiUrl: string
  teamId: string
  projectsRepository: typeof IProjectsRepository
}) => {
  console.log(`Fetching task data for item ${customItemId}...`)
  const [tasks_errors, tasks] = await projectsRepository.listTasksByTeamId({
    apiKey,
    apiUrl,
    teamId,
    customItemId
  })
  if (tasks_errors != null) {
    return err(tasks_errors)
  }
  console.log(`Fetching space data...`)
  const [spaces_errors, spaces] = await projectsRepository.getSpaceByTeamId({
    apiKey,
    apiUrl,
    teamId
  })
  if (spaces_errors != null) {
    return err(spaces_errors)
  }
  return ok({
    projects: tasks,
    spaces: spaces.spaces
  })
}

/**
 * Get data from archived folders, this does not include archived lists nor archived tasks.
 **/
export const projectListArchivedProjectsUseCase = async ({
  customItemId,
  teamId,
  apiKey,
  apiUrl,
  projectsRepository
}: {
  customItemId: string
  apiKey: string
  apiUrl: string
  teamId: string
  projectsRepository: typeof IProjectsRepository
}) => {
  console.log(`Fetching task data for item ${customItemId}...`)
  const [tasks_errors, tasks] = await projectsRepository.listArchivedTasksByTeamId({
    apiKey,
    apiUrl,
    teamId,
    customItemId
  })
  if (tasks_errors != null) {
    return err(tasks_errors)
  }

  console.log(`Fetching space data...`)

  const [spaces_errors, spaces] = await projectsRepository.getSpaceByTeamId({
    apiKey,
    apiUrl,
    teamId
  })
  if (spaces_errors != null) {
    return err(spaces_errors)
  }
  return ok({
    projects: tasks,
    spaces: spaces.spaces
  })
}

export const projectListActiveProjectsIdsUseCase = async ({
  apiKey,
  apiUrl,
  teamId,
  customItemId,
  projectsRepository
}: {
  customItemId: string
  apiKey: string
  apiUrl: string
  teamId: string
  projectsRepository: typeof IProjectsRepository
}) => {
  console.log(`Fetching task data for item ${customItemId}...`)
  const [errors, tasks] = await projectsRepository.listTasksByTeamId({
    apiKey,
    apiUrl,
    teamId,
    customItemId
  })
  console.log(`Fetching space data...`)
  if (errors != null) {
    return err(errors)
  }
  return ok(tasks.map((task) => task.id))
}

export const projectListArchivedProjectsIdsUseCase = async ({
  apiKey,
  apiUrl,
  teamId,
  customItemId,
  projectsRepository
}: {
  customItemId: string
  apiKey: string
  apiUrl: string
  teamId: string
  projectsRepository: typeof IProjectsRepository
}) => {
  console.log(`Fetching task data for item ${customItemId}...`)
  const [errors, tasks] = await projectsRepository.listArchivedTasksByTeamId({
    apiKey,
    apiUrl,
    teamId,
    customItemId
  })

  if (errors != null) {
    return err(errors)
  }
  console.log(`Fetching space data...`)
  return ok(tasks.map((task) => task.id))
}

export const projectsGetProjectsFromIdUseCase = async ({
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
  // NOTE: Allow maybe pass a source???
  const [error, file] = storageModule.readFile({ dir, filename: PROJECTS_IDS_FILENAME })
  if (error != null) {
    return err(error)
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
          if (error != null) {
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
  const [spaces_errors, spaces] = await projectsRepository.getSpaceByTeamId({
    teamId,
    apiKey,
    apiUrl
  })
  if (spaces_errors != null) {
    return err(spaces_errors)
  }
  return ok({
    projects: results,
    spaces: spaces.spaces
  })
}

export const projectsGetProjectsFromDirUseCase = ({
  projectsRepository,
  dir
}: {
  projectsRepository: typeof IProjectsRepository
  dir: string
}) => projectsRepository.getTasksFromDir({ dir })

export const projectsEvaluateProjectsFromDirUseCase = ({
  projectsRepository,
  dir
}: {
  projectsRepository: typeof IProjectsRepository
  dir: string
}) => {
  const [error, data] = projectsRepository.getTasksFromDirWithFile({ dir })
  if (error != null) {
    return err(error)
  }
  return ok(
    data.reduce(
      (acc, el) => {
        const duplicates = acc.projects.filter(
          (project) =>
            project.file &&
            el.file &&
            project.metadata.slug &&
            project.metadata.slug === el.metadata.slug
        )
        if (duplicates.length > 0) {
          const dups = [...duplicates.map((x) => x.file), el.file]
          acc.duplicates.push(`${el.metadata.title}: ${dups.join(' or ')}`)
        }

        acc.projects.push(el)
        return acc
      },
      { duplicates: [], projects: [] } as {
        duplicates: string[]
        projects: {
          content: string | null
          metadata: TaskMetadata
          file: string | null
        }[]
      }
    )
  )
}
