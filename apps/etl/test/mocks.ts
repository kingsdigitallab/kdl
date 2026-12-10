import { vi } from 'vitest'
import { err } from '../src/utils/errors.ts'
import { CUSTOM_ITEM_ID } from './helpers.ts'
import type { IStorageFileSystem } from '../src/infrastructure/storage.ts'
import type { IProjectsRepository } from '../src/projects/repository.ts'
import type { IPeopleRepository } from '../src/people/repository.ts'
import type { IOrganisationsRepository } from '../src/organisations/repository.ts'

export const storageModuleMock = () =>
  ({
    readFile: vi.fn(),
    listFiles: vi.fn(),
    writeFile: vi.fn(),
    renameFile: vi.fn()
  }) satisfies typeof IStorageFileSystem

export const projectsRepositoryMock = () =>
  ({
    getSpaceByTeamId: vi.fn(),
    getFoldersBySpaceId: vi.fn(),
    getListsByFolderId: vi.fn(),
    getTasksByListId: vi.fn(),
    listTasksByTeamId: vi.fn(),
    listArchivedTasksByTeamId: vi.fn(),
    getTaskById: vi.fn(),
    getTaskFromFile: vi.fn(),
    getTasksFromDir: vi.fn(),
    getTasksFromDirWithFile: vi.fn(),
    writeFile: vi.fn()
  }) satisfies typeof IProjectsRepository

export const peopleRepositoryMock = () =>
  ({ listFiles: vi.fn() }) satisfies typeof IPeopleRepository
export const organisationsRepositoryMock = () =>
  ({ readOrganisations: vi.fn(), writeFile: vi.fn() }) satisfies typeof IOrganisationsRepository

export const apiError = () =>
  err({ reason: 'API error', error: new Error(''), message: `There's been an issue fetching data` })
export const FSError = () => err({ reason: 'Filesystem error', error: new Error(''), message: `` })

export const base = { apiKey: 'key', apiUrl: 'http://api.test', teamId: 'team-1', dir: '/dest' }
export const args = (dir?: string) => ({
  customItemId: String(CUSTOM_ITEM_ID),
  dir: dir ?? ''
})

export const START_DATE = '1420070400000'
