import axios from 'axios'
import yaml from 'yaml'
import type {
  FoldersResponse,
  List,
  ListsResponse,
  SpacesResponse,
  Task,
  TaskMetadata,
  TaskResponse
} from './types.ts'
import { existsSync } from 'fs'
import { join } from 'node:path'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { batchMap, sleep } from '../utils/index.ts'
import { SLEEP_TIME } from '../utils/vars.ts'
import { err, ok, type ErrTypes } from '../utils/errors.ts'
const MODES = ['archived', 'not_archived']
const MAX_RETRIES = 3

export const createClient = ({ apiUrl, apiKey }: { apiUrl: string; apiKey: string }) => {
  const client = axios.create({
    baseURL: apiUrl,
    headers: {
      Authorization: apiKey,
      'Content-Type': 'application/json',
      accept: 'application/json'
    },
    timeout: 1000 * 60
  })
  client.interceptors.response.use(
    (response) => response,
    async (error) => {
      const config = error.config

      const shouldRetry =
        !error.response ||
        (error.response.status >= 500 && error.response.status < 600) ||
        error.response.status === 429

      if (!shouldRetry) {
        console.log(`Error but not retrying`)
        return Promise.reject(error)
      }

      config._retryCount = config._retryCount ?? 0

      if (config._retryCount >= MAX_RETRIES) {
        console.log(`Error but max retries exceeded`)
        return Promise.reject(error)
      }

      config._retryCount += 1
      console.log(`Retrying... ${config._retryCount} of ${MAX_RETRIES}`)
      const backoff = SLEEP_TIME * 2 ** config._retryCount
      await sleep(backoff)

      return client(config)
    }
  )
  return client
}

export const IProjectsRepository = {
  getSpaceByTeamId: async ({
    apiKey,
    apiUrl,
    teamId
  }: {
    apiKey: string
    apiUrl: string
    teamId: string
  }) => {
    try {
      const { data } = await createClient({ apiKey, apiUrl }).get<SpacesResponse>(
        `/team/${teamId}/space`
      )
      return ok(data)
    } catch (_err) {
      return err({ reason: 'API error', error: _err, message: 'Failed getting spaces by team' })
    }
  },
  getFoldersBySpaceId: async ({
    apiKey,
    apiUrl,
    spaceId
  }: {
    apiKey: string
    apiUrl: string
    spaceId: string
  }) => {
    try {
      const { data } = await createClient({ apiKey, apiUrl }).get<FoldersResponse>(
        `/space/${spaceId}/folder?archived=true`
      )
      return ok(data)
    } catch (_err) {
      return err({ reason: 'API error', error: _err, message: 'Failed getting folders by space' })
    }
  },
  getListsByFolderId: async ({
    apiKey,
    apiUrl,
    folderId
  }: {
    apiKey: string
    apiUrl: string
    folderId: string
  }) => {
    try {
      const { data } = await createClient({ apiKey, apiUrl }).get<ListsResponse>(
        `/folder/${folderId}/list`
      )
      return ok(data)
    } catch (_err) {
      return err({ reason: 'API error', error: _err, message: 'Failed getting lists by folder' })
    }
  },
  getTasksByListId: async ({
    apiKey,
    apiUrl,
    listId,
    customItemId
  }: {
    apiKey: string
    apiUrl: string
    listId: string
    customItemId: string
  }) => {
    try {
      const { data } = await createClient({ apiKey, apiUrl }).get<TaskResponse>(
        `/list/${listId}/task?custom_items[]=${customItemId}&include_closed=true`
      )
      return ok(data)
    } catch (_err) {
      return err({ reason: 'API error', error: _err, message: 'Failed getting tasks by list' })
    }
  },

  listTasksByTeamId: async ({
    apiKey,
    apiUrl,
    teamId,
    customItemId
  }: {
    apiKey: string
    apiUrl: string
    teamId: string
    customItemId: string
  }) => {
    const tasks = []
    let page = 0
    let isLastPage = false
    while (!isLastPage) {
      try {
        const taskResponse = await createClient({ apiKey, apiUrl }).get<TaskResponse>(
          `/team/${teamId}/task?custom_items[]=${customItemId}&page=${page}`
        )

        tasks.push(...taskResponse.data.tasks)

        if (taskResponse.data.last_page || taskResponse.data.tasks.length === 0) {
          isLastPage = true
        }

        page++
      } catch (_err) {
        return err({ reason: 'API error', error: _err, message: 'Failed listing tasks by team' })
      }
    }
    return ok(tasks)
  },
  listArchivedTasksByTeamId: async ({
    apiKey,
    apiUrl,
    teamId,
    customItemId
  }: {
    apiKey: string
    apiUrl: string
    teamId: string
    customItemId: string
  }) => {
    try {
      const client = createClient({ apiKey, apiUrl })
      console.log(`Fetching archived data - item ${customItemId}`)
      const spaces = await client.get<SpacesResponse>(`/team/${teamId}/space`)
      console.log(`Spaces: ${spaces.data.spaces.length}`)
      const { folders, folders_errors } = await Promise.allSettled(
        spaces.data.spaces.map((space) =>
          client
            .get<FoldersResponse>(`/space/${space.id}/folder?archived=true`)
            .then((res) => res.data.folders)
        )
      ).then((res) =>
        res.reduce(
          (acc, el) => {
            if (el.status === 'fulfilled') {
              const results = el.value.map((folder) => folder.id)
              acc.folders.push(...results)
              return acc
            }
            acc.folders_errors.push({
              reason: 'API error',
              message: `Error getting folders from space`,
              error: el.reason
            })
            return acc
          },
          { folders: [], folders_errors: [] } as { folders: string[]; folders_errors: ErrTypes[] }
        )
      )
      if (folders_errors.length > 0) {
        return err(folders_errors[0])
      }
      console.log(`Folders: ${folders.length}`)
      const batchedFolders = batchMap(folders, 50)
      let foldersBatch = 0
      let lists: string[] = []
      console.log(`Fetching lists of folder`)
      for (const folders of batchedFolders) {
        for (const mode of MODES) {
          const url = (id: string) =>
            mode === 'not_archived' ? `/folder/${id}/list` : `/folder/${id}/list?archived=true`
          console.log(`Batch ${foldersBatch + 1} of ${batchedFolders.length}; mode ${mode}`)
          const { data, errors } = await Promise.allSettled(
            folders.map((id) => client.get<ListsResponse>(url(id)))
          ).then((res) =>
            res.reduce(
              (acc, el) => {
                if (el.status === 'fulfilled') {
                  acc.data.push(...el.value.data.lists)
                  return acc
                }
                acc.errors.push({
                  reason: 'API error',
                  message: `Error getting tasks from list`,
                  error: el.reason
                })
                return acc
              },
              { data: [], errors: [] } as { data: List[]; errors: ErrTypes[] }
            )
          )
          if (errors.length > 0) {
            return err(errors[0])
          }
          lists = [...lists, ...data.map((x) => x.id)]
          await sleep(SLEEP_TIME)
        }
        foldersBatch++
      }
      console.log(`Lists: ${lists.length}`)
      const batchedLists = batchMap(lists, 50)
      let batch = 0
      let results: Task[] = []
      console.log(`Fetching tasks of list`)
      for (const lists of batchedLists) {
        for (const mode of MODES) {
          console.log(`Batch ${batch + 1} of ${batchedLists.length}; mode ${mode}`)
          // TODO: add generator fn
          // let page = 0
          // let isLastPage = false
          const url = (id: string) =>
            mode === 'not_archived'
              ? `/list/${id}/task?custom_items[]=${customItemId}&include_closed=true`
              : `/list/${id}/task?custom_items[]=${customItemId}&include_closed=true&archived=true`
          const { data, errors } = await Promise.allSettled(
            lists.map((id) => client.get<TaskResponse>(url(id)))
          ).then((res) =>
            res.reduce(
              (acc, el) => {
                if (el.status === 'fulfilled') {
                  acc.data.push(...el.value.data.tasks)
                  return acc
                }
                acc.errors.push({
                  reason: 'API error',
                  message: `Error getting tasks from list`,
                  error: el.reason
                })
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
        }
        batch++
      }
      console.log(`Archived tasks: ${results.length}`)
      return ok(results)
    } catch (_err) {
      return err({ reason: 'Unexpected', error: _err })
    }
  },

  getTaskById: async ({ id, apiKey, apiUrl }: { id: string; apiKey: string; apiUrl: string }) => {
    try {
      const { data } = await createClient({ apiKey, apiUrl }).get<Task>(`/task/${id}`)
      return ok(data)
    } catch (_err) {
      return err({ reason: 'API error', error: _err, message: 'Failed getting task by ID' })
    }
  },
  getTaskFromFile: ({ dir, filename }: { dir: string; filename: string }) => {
    // { content: string | null; metadata: TaskMetadata }
    const projectsDir = join(dir, 'projects')
    const file = join(projectsDir, filename)
    if (!existsSync(projectsDir)) {
      return err({ reason: 'Filesystem error', message: `Couldn't read dir ${projectsDir}` })
    }
    if (!existsSync(file)) {
      return ok({ content: null, metadata: {} })
    }
    const content = readFileSync(file, 'utf8')
    const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
    if (!match) {
      return err({
        reason: 'Invalid Data',
        message: `File ${file} doesn't contain valid markdown data`
      })
    }
    return ok({
      content: content,
      metadata: yaml.parse(match[1]) as TaskMetadata
    })
  },
  getTasksFromDir: ({ dir }: { dir: string }) => {
    if (!existsSync(dir)) {
      return err({ reason: 'Filesystem error', message: `Couldn't read dir ${dir}` })
    }
    const { files, errors } = readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .reduce(
        (acc, file) => {
          const content = readFileSync(join(dir, file), 'utf8')
          const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
          if (!match) {
            acc.errors.push({
              reason: 'Invalid Data',
              message: `File ${file} doesn't contain valid markdown data`
            })
            return acc
          }
          acc.files.push({
            content: content,
            metadata: yaml.parse(match[1]) as TaskMetadata
          })
          return acc
        },
        { files: [], errors: [] } as {
          files: { content: string; metadata: TaskMetadata }[]
          errors: ErrTypes[]
        }
      )

    if (errors.length > 0) {
      return err(errors[0])
    }
    return ok(files)
  },
  getTasksFromDirWithFile: ({ dir }: { dir: string }) => {
    const _dir = join(dir, `projects`)
    if (!existsSync(_dir)) {
      return err({ reason: 'Filesystem error', message: `Dir ${dir} doesn't exist` })
    }
    const { files, errors } = readdirSync(_dir)
      .filter((f) => f.endsWith('.md'))
      .reduce(
        (acc, file) => {
          const content = readFileSync(join(_dir, file), 'utf8')
          const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
          if (!match) {
            acc.errors.push({
              reason: 'Invalid Data',
              message: `File ${file} doesn't contain valid markdown data`
            })
            return acc
          }
          acc.files.push({
            content: content,
            metadata: yaml.parse(match[1]) as TaskMetadata,
            file
          })
          return acc
        },
        { files: [], errors: [] } as {
          files: { content: string; metadata: TaskMetadata; file: string }[]
          errors: ErrTypes[]
        }
      )

    if (errors.length > 0) {
      return err(errors[0])
    }
    return ok(files)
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

export const getProjectsRepository = () => IProjectsRepository
