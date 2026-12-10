import { getStorageModule } from '../infrastructure/storage.ts'
import { err } from '../utils/errors.ts'
import { assetsEvalUseCase } from './get.ts'
import { assetsSyncUseCase } from './update.ts'
import { resolveMode } from './utils.ts'

export const assetsEvalController = async ({
  dir,
  mode
}: {
  dir?: string
  mode: 'blog' | 'projects' | 'slides'
}) => {
  if (!dir) {
    return err({ reason: 'Input error', message: `You need to provide a dir` })
  }
  const [dirs_error, dirs] = resolveMode({ dir, mode })
  if (dirs_error !== null) {
    return err(dirs_error)
  }
  const storageModule = getStorageModule()
  return assetsEvalUseCase({ storageModule, ...dirs })
}

export const assetsSyncController = async ({
  dir,
  mode
}: {
  dir?: string
  mode: 'blog' | 'projects' | 'slides'
}) => {
  if (!dir) {
    return err({ reason: 'Input error', message: `You need to provide a dir` })
  }

  const [dirs_error, dirs] = resolveMode({ dir, mode })
  if (dirs_error !== null) {
    return err(dirs_error)
  }
  const storageModule = getStorageModule()
  return assetsSyncUseCase({ storageModule, ...dirs })
}
