import { join } from 'node:path'
import { IStorageFileSystem } from '../infrastructure/storage.ts'
import { evalAssetsInMarkdown, parseInvalidNameAsset } from './utils.ts'
import { err, ok } from '../utils/errors.ts'

export const assetsSyncUseCase = async ({
  dir,
  assets_dir,
  storageModule
}: {
  dir: string
  assets_dir: string
  storageModule: typeof IStorageFileSystem
}) => {
  const [assets_files_error, assets_files] = storageModule.listFiles({ dir: assets_dir })
  if (assets_files_error != null) {
    return err(assets_files_error)
  }
  const [docs_files_error, docs_files] = storageModule.listFiles({ dir })
  if (docs_files_error != null) {
    return err(docs_files_error)
  }
  const files = docs_files.map((filename) => {
    const [error, buffer] = storageModule.readFile({ dir, filename })
    if (error !== null) {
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
  const to_update = assets_files.map(parseInvalidNameAsset).filter((x) => x !== null)
  const { errors, data } = await files.reduce(
    evalAssetsInMarkdown({ assets: to_update }),
    Promise.resolve({ data: [], errors: [] })
  )
  if (errors.length > 0) {
    return err(errors[0])
  }
  // rename assets
  to_update
    .filter((asset) => asset.rename)
    .forEach(({ original, slug, extension }) => {
      storageModule.renameFile({
        from: join(assets_dir, original),
        to: join(assets_dir, `${slug}.${extension}`)
      })
    })
  // write files
  data.forEach(({ file, filename }) => {
    if (file) storageModule.writeFile({ dir, filename, content: file })
  })
  return ok({
    message: 'ok'
  })
}
