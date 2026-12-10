import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { CustomField, Task } from '../src/projects/types.ts'
import { slugify } from '../src/utils/index.ts'

export const CUSTOM_ITEM_ID = 1234

export const makeTmpDir = () => mkdtempSync(join(tmpdir(), 'kdl-etl'))

export const customField = ({
  name,
  value,
  options = []
}: {
  name: string
  value?: string | string[]
  options?: { id: string; label: string }[]
}): CustomField => ({
  id: `cf-${name}`,
  name,
  type: 'custom',
  type_config: {
    sorting: 'manual',
    options: options.map((opt, i) => ({ ...opt, color: '#000000', orderindex: i }))
  },
  date_created: '0',
  hide_from_guests: false,
  value,
  value_richtext: null,
  required: false
})

export const generateTask = ({
  name = 'Test Project',
  id = 'task-1',
  custom_fields = [],
  space_id = 'space-1',
  custom_item_id = CUSTOM_ITEM_ID
}: {
  id?: string
  name?: string
  custom_fields?: CustomField[]
  space_id?: string
  custom_item_id?: number
}): Task => ({
  id,
  custom_id: null,
  custom_item_id: custom_item_id,
  name,
  text_content: null,
  description: null,
  status: { status: 'Open', id: 'st1', color: '#000000', type: 'open', orderindex: 0 },
  orderindex: '0',
  date_created: '0',
  date_updated: '0',
  date_closed: null,
  date_done: null,
  archived: false,
  creator: {
    id: 1,
    username: 'user',
    email: 'user@example.com',
    color: '#ffffff',
    profilePicture: null
  },
  assignees: [],
  group_assignees: {},
  watchers: [],
  checklists: {},
  tags: [],
  parent: null,
  top_level_parent: null,
  priority: null,
  due_date: '0',
  start_date: '0',
  points: null,
  time_estimate: null,
  custom_fields: custom_fields,
  dependencies: {},
  linked_tasks: {},
  locations: {},
  team_id: 'team-1',
  url: 'https://clickup.example/task-1',
  sharing: {
    public: false,
    public_share_expires_on: null,
    public_fields: {} as Task['sharing']['public_fields'],
    token: null,
    seo_optimized: false
  },
  permission_level: 'create',
  list: { id: 'list-1', name: 'List', access: true },
  project: { id: 'project-1', name: 'Project', hidden: false, access: true },
  folder: { id: 'folder-1', name: 'Folder', hidden: false, access: true },
  space: { id: space_id },
  time_estimates_by_user: []
})

export const generateTasks = ({
  name = 'Test Project',
  custom_fields = [],
  space_id = 'space-1',
  custom_item_id = CUSTOM_ITEM_ID,
  amount = 1,
  start_at = 0
}: {
  name?: string
  custom_fields?: CustomField[]
  space_id?: string
  custom_item_id?: number
  amount?: number
  start_at?: number
}): Task[] => {
  const tasks: Task[] = []
  for (let i = 0; i < amount; i++) {
    tasks.push(
      generateTask({
        custom_fields,
        custom_item_id,
        id: `task-${i + start_at}`,
        name: `${name} - ${i + start_at}`,
        space_id
      })
    )
  }
  return tasks
}

export const generateMember = (name: string) => {
  const slug = slugify(name)
  return {
    content: '---\ntitle: P\n---\n\nbody',
    metadata: {
      title: 'Project',
      members: [{ name, slug, roleName: 'Researcher' }]
    }
  }
}
