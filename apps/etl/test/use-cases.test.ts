import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { join } from 'node:path'
import { organisationCreateOrganisationsUseCase } from '../src/organisations/create.ts'
import { projectsEvaluateProjectsFromDirUseCase } from '../src/projects/get.ts'
import {
  projectGenerateMarkdownFromIdsUseCase,
  projectGeneratePeopleFromDirUseCase,
  projectsSyncIdFileUseCase
} from '../src/projects/update.ts'
import { ok } from '../src/utils/errors.ts'
import { customField, generateMember, generateTask, generateTasks } from './helpers.ts'
import { ORGANISATIONS_DIR } from '../src/utils/vars.ts'
import {
  projectsRepositoryMock,
  peopleRepositoryMock,
  organisationsRepositoryMock,
  storageModuleMock,
  START_DATE,
  args,
  base,
  FSError,
  apiError
} from './mocks.ts'

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('action: sync', () => {
  it('fail at active tasks err', async () => {
    const repository = projectsRepositoryMock()
    const storage = storageModuleMock()
    repository.listTasksByTeamId.mockResolvedValue(apiError())
    repository.listArchivedTasksByTeamId.mockResolvedValue(ok([]))

    const [error] = await projectsSyncIdFileUseCase({
      ...base,
      ...args(),
      projectsRepository: repository,
      storageModule: storage
    })

    expect(error?.reason).toBe('API error')
    expect(repository.listArchivedTasksByTeamId).not.toHaveBeenCalled()
    expect(storage.writeFile).not.toHaveBeenCalled()
  })

  it('fail at archived tasks err', async () => {
    const repository = projectsRepositoryMock()
    const storage = storageModuleMock()
    repository.listTasksByTeamId.mockResolvedValue(ok([]))
    repository.listArchivedTasksByTeamId.mockResolvedValue(apiError())

    const [error] = await projectsSyncIdFileUseCase({
      ...base,
      ...args(),
      projectsRepository: repository,
      storageModule: storage
    })

    expect(repository.listTasksByTeamId).toHaveBeenCalled()
    expect(repository.listArchivedTasksByTeamId).toHaveBeenCalled()
    expect(error?.reason).toBe('API error')
    expect(storage.writeFile).not.toHaveBeenCalled()
  })

  it('merge and write tasks', async () => {
    const repository = projectsRepositoryMock()
    const storage = storageModuleMock()
    const active = generateTasks({ name: 'Active Project', amount: 4 })
    const archived = generateTask({ name: 'Old Project', id: 'old-archived-task-5' })

    repository.listTasksByTeamId.mockResolvedValue(ok(active))
    repository.listArchivedTasksByTeamId.mockResolvedValue(ok([archived]))
    storage.readFile.mockReturnValue(ok(Buffer.from(JSON.stringify([{ id: 'local-only' }]))))

    const [error] = await projectsSyncIdFileUseCase({
      ...base,
      customItemId: '1004',
      projectsRepository: repository,
      storageModule: storage
    })

    expect(error).toBeNull()
    expect(storage.writeFile).toHaveBeenCalledTimes(1)
    const { dir, filename, content } = storage.writeFile.mock.calls[0][0]
    expect(dir).toBe('/dest')
    expect(filename).toBe('projects.json')
    const ids = JSON.parse(content).map((x: { id: string }) => x.id)
    expect(ids.sort()).toEqual([
      'local-only',
      'old-archived-task-5',
      'task-0',
      'task-1',
      'task-2',
      'task-3'
    ])
  })

  it('write file if missing index', async () => {
    const repo = projectsRepositoryMock()
    const storage = storageModuleMock()
    repo.listTasksByTeamId.mockResolvedValue(ok(generateTasks({})))
    repo.listArchivedTasksByTeamId.mockResolvedValue(ok([]))
    storage.readFile.mockReturnValue(FSError())

    const [error] = await projectsSyncIdFileUseCase({
      ...base,
      customItemId: '1004',
      projectsRepository: repo,
      storageModule: storage
    })

    expect(error).toBeNull()
    expect(storage.writeFile).toHaveBeenCalledTimes(1)
  })
})

describe('action: write-projects', () => {
  const idsFile = (ids: { id: string }[]) => ok(Buffer.from(JSON.stringify(ids)))
  it('err if missing index', async () => {
    const repository = projectsRepositoryMock()
    const storage = storageModuleMock()
    storage.readFile.mockReturnValue(FSError())

    const [error] = await projectGenerateMarkdownFromIdsUseCase({
      ...base,
      projectsRepository: repository,
      storageModule: storage
    })

    expect(error?.reason).toBe('Filesystem error')
    expect(repository.getTaskById).not.toHaveBeenCalled()
  })

  it('fail on fetch err', async () => {
    const repository = projectsRepositoryMock()
    const storage = storageModuleMock()
    storage.readFile.mockReturnValue(idsFile(generateTasks({ amount: 2 })))
    repository.getTaskById
      .mockResolvedValueOnce(ok(generateTask({})))
      .mockResolvedValueOnce(apiError())

    const [error] = await projectGenerateMarkdownFromIdsUseCase({
      ...base,
      projectsRepository: repository,
      storageModule: storage
    })

    expect(error?.reason).toBe('API error')
    expect(repository.getSpaceByTeamId).not.toHaveBeenCalled()
    expect(storage.writeFile).not.toHaveBeenCalled()
  })

  it('fetch tasks and write md file each', async () => {
    const repository = projectsRepositoryMock()
    const storage = storageModuleMock()
    const tasks = generateTasks({
      amount: 5,
      custom_fields: [customField({ name: 'Project start date', value: START_DATE })]
    })
    storage.readFile.mockReturnValue(idsFile(tasks))
    tasks.forEach((task) => repository.getTaskById.mockResolvedValueOnce(ok(task)))
    repository.getSpaceByTeamId.mockResolvedValue(ok({ spaces: [] }))
    repository.getTaskFromFile.mockReturnValue(ok({ content: null, metadata: {} }))

    const [error, written] = await projectGenerateMarkdownFromIdsUseCase({
      ...base,
      projectsRepository: repository,
      storageModule: storage
    })

    expect(error).toBeNull()
    expect(written).toHaveLength(5)
    expect(storage.writeFile).toHaveBeenCalledTimes(5)
    tasks.forEach((_, i) => {
      const content = `---
draft: true
title: Test Project - ${i}
name: Test Project - ${i}
tags:
  - projects
alternateName: null
slug: test-project-${i}
foundingDate: 2015-01-01
dissolutionDate: ""
creativeWorkStatus: Active
keywords: []
funders: []
departments: []
members: []
sla:
  start: null
  end: null
---
`
      expect(storage.writeFile).toHaveBeenNthCalledWith(
        i + 1,
        expect.objectContaining({
          filename: `2015-01-01-test-project-${i}.md`,
          dir: join('/dest', 'projects'),
          content
        })
      )
    })
  })
})

describe('action: write-orgs', () => {
  it('err on fail', async () => {
    const storage = storageModuleMock()
    const repository = organisationsRepositoryMock()
    repository.readOrganisations.mockReturnValue(FSError())

    const [error] = await organisationCreateOrganisationsUseCase({
      dir: '/dest',
      names: ['KDL'],
      tag: 'organisations',
      storageModule: storage,
      organisationsRepository: repository
    })

    expect(error?.reason).toBe('Filesystem error')
    expect(storage.writeFile).not.toHaveBeenCalled()
  })

  it('skips "External", write the remaining organisations', async () => {
    const storage = storageModuleMock()
    const orgs = organisationsRepositoryMock()
    orgs.readOrganisations.mockReturnValue(ok([]))

    const [error, created] = await organisationCreateOrganisationsUseCase({
      dir: '/dest',
      names: ['External', `King's Digital Lab`, "King's College London"],
      tag: 'organisations',
      storageModule: storage,
      organisationsRepository: orgs
    })

    expect(error).toBeNull()
    expect(created).toHaveLength(2)
    expect(storage.writeFile).toHaveBeenCalledTimes(2)
    let i = 1
    for (const call of storage.writeFile.mock.calls) {
      const { dir, filename } = call[0]
      expect(dir).toBe(join('/dest', ORGANISATIONS_DIR))
      if (i === 1) {
        expect(filename).toBe('kings-digital-lab.md')
      }
      if (i === 2) {
        expect(filename).toBe('kings-college-london.md')
      }
      i++
    }
  })
})

describe('action: write-people', () => {
  it('return on fs err', async () => {
    const projectsRepository = projectsRepositoryMock()
    const storage = storageModuleMock()
    const peopleRepository = peopleRepositoryMock()
    projectsRepository.getTasksFromDir.mockReturnValue(FSError())

    const [error] = await projectGeneratePeopleFromDirUseCase({
      dir: '/dest',
      projectsRepository: projectsRepository,
      storageModule: storage,
      peopleModule: peopleRepository
    })

    expect(error?.reason).toBe('Filesystem error')
    expect(peopleRepository.listFiles).not.toHaveBeenCalled()
  })

  it('only write missing', async () => {
    const projectsRepository = projectsRepositoryMock()
    const storage = storageModuleMock()
    const peopleRepository = peopleRepositoryMock()
    projectsRepository.getTasksFromDir.mockReturnValue(
      ok([generateMember('Bort Simpson'), generateMember('Lisa Simpson')])
    )
    peopleRepository.listFiles.mockReturnValue(ok(['lisa-simpson']))
    storage.writeFile.mockReturnValue(ok({ message: 'ok' }))

    const [error, missing] = await projectGeneratePeopleFromDirUseCase({
      dir: '/dest',
      projectsRepository: projectsRepository,
      storageModule: storage,
      peopleModule: peopleRepository
    })

    expect(error).toBeNull()
    expect(missing).toEqual(['bort-simpson'])
    expect(storage.writeFile).toHaveBeenCalledTimes(1)
    const content = `---
title: Bort Simpson
slug: bort-simpson
jobTitle: null
memberOf:
  - startDate: null
    endDate: null
    organisation:
      name: King's Digital Lab
      slug: kdl
    roleName: Researcher
tags:
  - people
---
`
    expect(storage.writeFile).toHaveBeenCalledWith(
      expect.objectContaining({
        content,
        dir: join('/dest', 'about/people'),
        filename: 'bort-simpson.md'
      })
    )
  })
})

describe('action: evaluate', () => {
  it('get duplicate slugs', () => {
    const repository = projectsRepositoryMock()
    repository.getTasksFromDirWithFile.mockReturnValue(
      ok([
        {
          content: '---\ntitle: A\n---\nbody',
          metadata: { title: 'Project A', slug: 'same-slug' },
          file: '2015-01-01-same-slug.md'
        },
        {
          content: '---\ntitle: B\n---\nbody',
          metadata: { title: 'Project B', slug: 'same-slug' },
          file: '2015-01-02-same-slug.md'
        }
      ])
    )

    const [error, result] = projectsEvaluateProjectsFromDirUseCase({
      dir: '/dest',
      projectsRepository: repository
    })

    expect(error).toBeNull()
    expect(result?.duplicates).toEqual([
      'Project B: 2015-01-01-same-slug.md or 2015-01-02-same-slug.md'
    ])
  })
})
