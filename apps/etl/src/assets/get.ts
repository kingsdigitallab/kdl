import { join } from 'node:path'
import { IStorageFileSystem } from '../infrastructure/storage.ts'
import slugify from '@sindresorhus/slugify'
import { IMAGES_DIR } from '../utils/vars.ts'
import { evalAssetsInMarkdown } from './utils.ts'
import { err, ok, type ErrTypes } from '../utils/errors.ts'

export const assetsEvalUseCase = async ({
  dir,
  storageModule,
  mode
}: {
  dir: string
  storageModule: typeof IStorageFileSystem
  mode: 'blog' | 'projects' | 'slides'
}) => {
  const mode_dir = join(dir, mode)
  const assets_dir = join(dir, IMAGES_DIR, mode)
  const [assets_files_error, assets_files] = storageModule.listFiles({ dir: assets_dir })
  if (assets_files_error != null) {
    return err(assets_files_error)
  }
  const [docs_files_error, docs_files] = storageModule.listFiles({ dir: mode_dir })
  if (docs_files_error != null) {
    return err(docs_files_error)
  }
  const files = docs_files.map((filename) => {
    const [error, buffer] = storageModule.readFile({ dir: mode_dir, filename })
    if (error != null) {
      return {
        filename,
        file: null
      }
    }
    return {
      filename,
      file: buffer.toString()
    }
  })
  const to_update = assets_files
    .map((asset) => {
      const original = asset
      const extension = asset.split('.').at(-1)
      const without_extension = asset.split('.').slice(0, -1).join('.')
      const slug = slugify(without_extension)
      if (slug === without_extension) {
        return null
      }
      return {
        original,
        extension,
        without_extension,
        slug,
        rename: false
      }
    })
    .filter((x) => x !== null)

  const { errors, data } = await files.reduce(
    evalAssetsInMarkdown({ assets: to_update }),
    Promise.resolve({ data: [], errors: [] }) as Promise<{
      data: { file?: string; filename: string }[]
      errors: ErrTypes[]
    }>
  )
  if (errors.length > 0) {
    return err(errors[0])
  }

  const results = data.map((y) => y.filename)

  return ok({
    assets: to_update?.filter((asset) => asset.rename).map((asset) => asset.original),
    files: results
  })
}
