import { getStorageModule } from '../infrastructure/storage.ts'
import {
  projectListActiveProjectsUseCase,
  projectListArchivedProjectsUseCase,
  projectsGetProjectsFromIdUseCase
} from '../projects/get.ts'
import { getProjectsRepository } from '../projects/repository.ts'
import { projectsConvertToYamlResolver } from '../projects/resolvers.ts'
import type { OrganisationMetadata, TaskMetadata } from '../projects/types.ts'
import { err, ok, type ErrTypes } from '../utils/errors.ts'
import { organisationCreateOrganisationsUseCase } from './create.ts'
import { getOrganisationRepository } from './repository.ts'

export const organisationsSyncFromRemoteProjectsController = async ({
  apiKey,
  apiUrl,
  teamId,
  customItemId,
  dir
}: {
  customItemId?: string
  apiKey?: string
  apiUrl?: string
  teamId?: string
  dir?: string
}) => {
  if (!apiKey) {
    return err({ reason: 'Input error', message: `You need to provide an API Key` })
  }
  if (!apiUrl) {
    return err({ reason: 'Input error', message: `You need to provide an API URL` })
  }
  if (!teamId) {
    return err({ reason: 'Input error', message: `You need to provide a Team ID` })
  }
  if (!customItemId) {
    return err({ reason: 'Input error', message: `You need to provide a Custom item ID` })
  }
  if (!dir) {
    return err({ reason: 'Input error', message: `You need to provide a dir` })
  }

  const organisationsRepository = getOrganisationRepository()
  const projectsRepository = getProjectsRepository()
  const [active_errors, active] = await projectListActiveProjectsUseCase({
    apiKey,
    apiUrl,
    customItemId,
    projectsRepository,
    teamId
  })
  if (active_errors != null) {
    return err(active_errors)
  }
  const [archived_errors, archived] = await projectListArchivedProjectsUseCase({
    apiKey,
    apiUrl,
    customItemId,
    projectsRepository,
    teamId
  })
  if (archived_errors != null) {
    return err(archived_errors)
  }

  const data = { projects: [...active.projects, ...archived.projects], spaces: active.spaces }
  const storageModule = getStorageModule()

  const { markdown_errors, markdown } = await Promise.all(
    data.projects.map((project) =>
      projectsConvertToYamlResolver({
        projectsRepository,
        outputPath: dir,
        project,
        spaces: data.spaces
      })
    )
  ).then((res) =>
    res.reduce(
      (acc, [errors, data]) => {
        if (errors != null) {
          acc.markdown_errors.push(errors)
          return acc
        }
        if (data) {
          acc.markdown.push(data)
        }
        return acc
      },
      { markdown: [], markdown_errors: [] } as {
        markdown: { metadata: TaskMetadata; content: string | null }[]
        markdown_errors: ErrTypes[]
      }
    )
  )
  if (markdown_errors != null) {
    return err(markdown_errors[0])
  }
  const { funders_errors, funders } = await Promise.all(
    markdown.map((data) =>
      organisationCreateOrganisationsUseCase({
        organisationsRepository,
        dir,
        names:
          data?.metadata.funders
            ?.filter((funder) => funder.name)
            .map((funder) => funder.name)
            .filter((x) => x !== undefined) ?? [],
        tag: 'organisations',
        storageModule
      })
    )
  ).then((res) =>
    res.reduce(
      (acc, [errors, data]) => {
        if (errors != null) {
          acc.funders_errors.push(errors)
          return acc
        }
        if (data) {
          acc.funders.push(...data)
        }
        return acc
      },
      { funders: [], funders_errors: [] } as {
        funders: { metadata: OrganisationMetadata; content: string | null }[]
        funders_errors: ErrTypes[]
      }
    )
  )
  if (funders_errors.length > 0) {
    return err(funders_errors[0])
  }
  const { departments, departments_errors } = await Promise.all(
    markdown.map((data) =>
      organisationCreateOrganisationsUseCase({
        organisationsRepository,
        dir,
        names:
          data?.metadata.departments
            ?.filter((funder) => funder.name)
            .map((funder) => funder.name) ?? [],
        tag: 'departments',
        storageModule
      })
    )
  ).then((res) =>
    res.reduce(
      (acc, [errors, data]) => {
        if (errors != null) {
          acc.departments_errors.push(errors)
          return acc
        }
        if (data) {
          acc.departments.push(...data)
        }
        return acc
      },
      { departments: [], departments_errors: [] } as {
        departments: { metadata: OrganisationMetadata; content: string | null }[]
        departments_errors: ErrTypes[]
      }
    )
  )

  if (departments_errors.length > 0) {
    return err(departments_errors[0])
  }
  return ok({ funders, departments })
}

export const organisationsSyncFromActiveProjectsController = async ({
  apiKey,
  apiUrl,
  teamId,
  customItemId,
  dir
}: {
  customItemId?: string
  apiKey?: string
  apiUrl?: string
  teamId?: string
  dir?: string
}) => {
  if (!apiKey) {
    return err({ reason: 'Input error', message: `You need to provide an API Key` })
  }
  if (!apiUrl) {
    return err({ reason: 'Input error', message: `You need to provide an API URL` })
  }
  if (!teamId) {
    return err({ reason: 'Input error', message: `You need to provide a Team ID` })
  }
  if (!customItemId) {
    return err({ reason: 'Input error', message: `You need to provide a Custom item ID` })
  }
  if (!dir) {
    return err({ reason: 'Input error', message: `You need to provide a dir` })
  }

  const storageModule = getStorageModule()
  const projectsRepository = getProjectsRepository()
  const organisationsRepository = getOrganisationRepository()
  const [projects_error, projects] = await projectListActiveProjectsUseCase({
    apiKey,
    apiUrl,
    customItemId,
    projectsRepository,
    teamId
  })

  if (projects_error != null) {
    return err(projects_error)
  }

  const { metadata, metadata_errors } = await Promise.all(
    projects.projects
      .map((project) =>
        projectsConvertToYamlResolver({
          projectsRepository,
          outputPath: dir,
          project,
          spaces: projects.spaces
        })
      )
      .filter((data) => data !== null)
  ).then((res) =>
    res.reduce(
      (acc, [errors, data]) => {
        if (errors != null) {
          acc.metadata_errors.push(errors)
          return acc
        }
        if (data) acc.metadata.push(data)
        return acc
      },
      { metadata: [], metadata_errors: [] } as {
        metadata: { metadata: TaskMetadata; content: string | null }[]
        metadata_errors: ErrTypes[]
      }
    )
  )
  if (metadata_errors.length > 0) {
    return err(metadata_errors[0])
  }
  const { funders, funders_errors } = await Promise.all(
    metadata.map((data) =>
      organisationCreateOrganisationsUseCase({
        organisationsRepository,
        dir,
        names:
          data?.metadata?.funders
            ?.map((funder) => funder.name)
            .filter((funder) => funder !== undefined) ?? [],
        tag: 'organisations',
        storageModule
      })
    )
  ).then((res) =>
    res.reduce(
      (acc, [errors, data]) => {
        if (errors != null) {
          acc.funders_errors.push(errors)
          return acc
        }
        if (data) acc.funders.push(...data)
        return acc
      },
      { funders: [], funders_errors: [] } as {
        funders: { metadata: OrganisationMetadata; content: string | null }[]
        funders_errors: ErrTypes[]
      }
    )
  )
  if (funders_errors.length > 0) {
    return err(funders_errors[0])
  }
  const { departments, departments_errors } = await Promise.all(
    metadata.map((data) =>
      organisationCreateOrganisationsUseCase({
        organisationsRepository,
        dir,
        names:
          data?.metadata.departments
            ?.filter((funder) => funder.name)
            .map((funder) => funder.name) ?? [],
        tag: 'departments',
        storageModule
      })
    )
  ).then((res) =>
    res.reduce(
      (acc, [errors, data]) => {
        if (errors != null) {
          acc.departments_errors.push(errors)
          return acc
        }
        if (data) {
          acc.departments.push(...data)
        }
        return acc
      },
      { departments: [], departments_errors: [] } as {
        departments: { metadata: OrganisationMetadata; content: string | null }[]
        departments_errors: ErrTypes[]
      }
    )
  )

  if (departments_errors.length > 0) {
    return err(departments_errors[0])
  }
  return ok({ funders, departments })
}

export const organisationsSyncFromProjectsIdsFileController = async ({
  apiKey,
  apiUrl,
  teamId,
  dir
}: {
  apiKey?: string
  apiUrl?: string
  teamId?: string
  dir?: string
}) => {
  if (!apiKey) {
    return err({ reason: 'Input error', message: `You need to provide an API Key` })
  }
  if (!apiUrl) {
    return err({ reason: 'Input error', message: `You need to provide an API URL` })
  }
  if (!teamId) {
    return err({ reason: 'Input error', message: `You need to provide a Team ID` })
  }
  if (!dir) {
    return err({ reason: 'Input error', message: `You need to provide a dir` })
  }
  const projectsRepository = getProjectsRepository()
  const storageModule = getStorageModule()
  const organisationsRepository = getOrganisationRepository()
  const [projects_errors, projects] = await projectsGetProjectsFromIdUseCase({
    apiKey,
    apiUrl,
    projectsRepository,
    teamId,
    storageModule,
    dir
  })
  if (projects_errors !== null) {
    return err(projects_errors)
  }

  const { metadata, metadata_errors } = await Promise.all(
    projects.projects
      .filter((data) => data !== null)
      .map((project) =>
        projectsConvertToYamlResolver({
          projectsRepository,
          outputPath: dir,
          project,
          spaces: projects.spaces
        })
      )
      .filter((data) => data !== null)
  ).then((res) =>
    res.reduce(
      (acc, [errors, data]) => {
        if (errors != null) {
          acc.metadata_errors.push(errors)
          return acc
        }
        if (data) acc.metadata.push(data)
        return acc
      },
      { metadata: [], metadata_errors: [] } as {
        metadata: { metadata: TaskMetadata; content: string | null }[]
        metadata_errors: ErrTypes[]
      }
    )
  )
  if (metadata_errors.length > 0) {
    return err(metadata_errors[0])
  }
  const { funders, funders_errors } = await Promise.all(
    metadata.map((data) =>
      organisationCreateOrganisationsUseCase({
        organisationsRepository,
        dir,
        names:
          data?.metadata.funders
            ?.filter((funder) => funder.name)
            .map((funder) => funder.name)
            .filter((x) => x !== undefined) ?? [],
        tag: 'organisations',
        storageModule
      })
    )
  ).then((res) =>
    res.reduce(
      (acc, [errors, data]) => {
        if (errors != null) {
          acc.funders_errors.push(errors)
          return acc
        }
        if (data) acc.funders.push(...data)
        return acc
      },
      { funders: [], funders_errors: [] } as {
        funders: { metadata: OrganisationMetadata; content: string | null }[]
        funders_errors: ErrTypes[]
      }
    )
  )
  if (funders_errors.length > 0) {
    return err(funders_errors[0])
  }

  const { departments, departments_errors } = await Promise.all(
    metadata.map((data) =>
      organisationCreateOrganisationsUseCase({
        organisationsRepository,
        dir,
        names:
          data?.metadata.departments
            ?.filter((funder) => funder.name)
            .map((funder) => funder.name) ?? [],
        tag: 'departments',
        storageModule
      })
    )
  ).then((res) =>
    res.reduce(
      (acc, [errors, data]) => {
        if (errors != null) {
          acc.departments_errors.push(errors)
          return acc
        }
        if (data) {
          acc.departments.push(...data)
        }
        return acc
      },
      { departments: [], departments_errors: [] } as {
        departments: { metadata: OrganisationMetadata; content: string | null }[]
        departments_errors: ErrTypes[]
      }
    )
  )

  if (departments_errors.length > 0) {
    return err(departments_errors[0])
  }
  return ok({ funders, departments })
}
