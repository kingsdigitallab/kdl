import { assetsEvalController, assetsSyncController } from '../src/assets/controllers.ts'
import { organisationsSyncFromProjectsIdsFileController } from '../src/organisations/controllers.ts'
import {
  projectsEvaluateProjectsController,
  projectsGenerateMarkdownFromIdsController,
  projectsGeneratePeopleFromDirController,
  projectsSyncIdFileController
} from '../src/projects/controllers.ts'
import { errFmtCLI, type ErrTypes } from '../src/utils/errors.ts'

type Args = '--action' | '--dest' | '--item-id'
type Required = { required: true; message: string; options?: string[] }
type Optional = { required: false }

export const getArg = (arg: Args, options: Optional | Required) => {
  const index = process.argv.findIndex((el) => el.startsWith(arg))
  if (options.required && index === -1) {
    console.error(options.message)
    process.exit(1)
  }
  if (index === -1) {
    return [arg, undefined]
  }
  const value = String(process.argv[index].split('=')[1])
  if (options.required && value === 'undefined') {
    console.error(options.message)
    process.exit(1)
  }
  if (options?.required && options.options && !options.options.find((option) => option === value)) {
    console.error(`${arg} must be one of [${options.options.join(', ')}]; it was: ${value}`)
    process.exit(1)
  }

  return [arg, value]
}

export const handleArgs = (args: Record<Args, Optional | Required>) => {
  const results = Object.fromEntries(
    Object.entries(args).map((x: [Args, Optional | Required]) => getArg(...x))
  ) as Record<Args, string | undefined>
  return results
}

const main = async () => {
  console.time('etl')
  const apiKey = process.env.CLICKUP_API_KEY
  const apiUrl = 'https://api.clickup.com/api/v2'
  const teamId = process.env.CLICKUP_TEAM_ID
  const args = handleArgs({
    '--action': {
      required: true,
      options: [
        'sync',
        'write-projects',
        'write-orgs',
        'write-people',
        'evaluate',
        'assets-evaluate-blog',
        'assets-sync-blog',
        'assets-evaluate-projects',
        'assets-sync-projects',
        'assets-evaluate-slides',
        'assets-sync-slides'
      ],
      message: `You need to provide an --action.`
    },
    '--dest': {
      required: true,
      message: `You need to provide an --dest.`
    },
    '--item-id': { required: false }
  })

  if (args['--action'] === 'sync') {
    const [errors, results] = await projectsSyncIdFileController({
      teamId,
      apiKey,
      apiUrl,
      dir: args['--dest'],
      customItemId: args['--item-id']
    })
    if (errors !== null) {
      return handleExit(errors)
    }
    console.log(JSON.stringify(results, null, 2))
  }
  if (args['--action'] === 'write-projects') {
    const [errors, results] = await projectsGenerateMarkdownFromIdsController({
      teamId,
      apiKey,
      apiUrl,
      dir: args['--dest']
    })
    if (errors !== null) {
      return handleExit(errors)
    }
    console.log(JSON.stringify(results, null, 2))
  }
  if (args['--action'] === 'write-orgs') {
    const [errors, results] = await organisationsSyncFromProjectsIdsFileController({
      teamId,
      apiKey,
      apiUrl,
      dir: args['--dest']
    })
    if (errors !== null) {
      return handleExit(errors)
    }
    console.log(JSON.stringify(results, null, 2))
  }
  if (args['--action'] === 'write-people') {
    const [errors, results] = await projectsGeneratePeopleFromDirController({ dir: args['--dest'] })
    if (errors !== null) {
      return handleExit(errors)
    }
    console.log(JSON.stringify(results, null, 2))
  }
  if (args['--action'] === 'evaluate') {
    const [errors, results] = projectsEvaluateProjectsController({ dir: args['--dest'] })
    if (errors !== null) {
      return handleExit(errors)
    }
    if (results.duplicates) {
      console.log(JSON.stringify(results.duplicates, null, 2))
    }
  }
  if (args['--action'] === 'assets-evaluate-blog') {
    const [errors, results] = await assetsEvalController({ dir: args['--dest'], mode: 'blog' })
    if (errors !== null) {
      return handleExit(errors)
    }
    console.log(JSON.stringify(results, null, 2))
  }
  if (args['--action'] === 'assets-sync-blog') {
    const [errors, results] = await assetsSyncController({ dir: args['--dest'], mode: 'blog' })
    if (errors !== null) {
      return handleExit(errors)
    }
    console.log(JSON.stringify(results, null, 2))
  }
  if (args['--action'] === 'assets-evaluate-projects') {
    const [errors, results] = await assetsEvalController({ dir: args['--dest'], mode: 'projects' })
    if (errors !== null) {
      return handleExit(errors)
    }
    console.log(JSON.stringify(results, null, 2))
  }
  if (args['--action'] === 'assets-sync-projects') {
    const [errors, results] = await assetsSyncController({ dir: args['--dest'], mode: 'projects' })
    if (errors !== null) {
      return handleExit(errors)
    }
    console.log(JSON.stringify(results, null, 2))
  }
  if (args['--action'] === 'assets-evaluate-slides') {
    const [errors, results] = await assetsEvalController({ dir: args['--dest'], mode: 'slides' })
    if (errors !== null) {
      return handleExit(errors)
    }
    console.log(JSON.stringify(results, null, 2))
  }
  if (args['--action'] === 'assets-sync-slides') {
    const [errors, results] = await assetsSyncController({ dir: args['--dest'], mode: 'slides' })
    if (errors !== null) {
      return handleExit(errors)
    }
    console.log(JSON.stringify(results, null, 2))
  }
  console.log(`Action: ${args['--action']}`)
  console.timeEnd('etl')
}

const handleExit = (errors: ErrTypes) => {
  const err = errFmtCLI(errors)
  console.error(err)
  console.timeEnd('etl')
  process.exit(err[0])
}

main()
