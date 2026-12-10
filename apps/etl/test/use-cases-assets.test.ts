import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assetsEvalUseCase } from '../src/assets/get.ts'
import { assetsSyncUseCase } from '../src/assets/update.ts'
import { err, ok } from '../src/utils/errors.ts'
import { IMAGES_DIR } from '../src/utils/vars.ts'
import { FSError, storageModuleMock } from './mocks.ts'

const DIR = '/dest'
const MODE = 'blog'
const MODE_DIR = join(DIR, MODE)
const ASSETS_DIR = join(DIR, IMAGES_DIR, MODE)

const POST = '---\ntitle: Post\n---\n\nAn image: ![alt](my cool image.png "title")\n'

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('action: assets-evaluate-[mode]', () => {
  it('fail on missing assets dir', async () => {
    const storage = storageModuleMock()
    storage.listFiles.mockImplementation(({ dir }: { dir: string }) =>
      dir === MODE_DIR
        ? ok(['post.md'])
        : err({ reason: 'Filesystem error', message: `Directory doesn't exist` })
    )

    const [error] = await assetsEvalUseCase({
      storageModule: storage,
      dir: 'to fail',
      assets_dir: 'to fail'
    })
    expect(error?.reason).toBe('Filesystem error')
    expect(storage.listFiles).toHaveBeenCalledOnce()
  })

  it('fail on missing docs dir', async () => {
    const storage = storageModuleMock()
    storage.listFiles.mockImplementation(({ dir }: { dir: string }) =>
      dir === ASSETS_DIR
        ? ok(['my cool image.png'])
        : err({ reason: 'Filesystem error', message: `Directory doesn't exist` })
    )

    const [error] = await assetsEvalUseCase({
      dir: 'to fail',
      assets_dir: ASSETS_DIR,
      storageModule: storage
    })

    expect(error?.reason).toBe('Filesystem error')
    expect(storage.listFiles).toHaveBeenCalledTimes(2)
  })

  it('eval assets to rename', async () => {
    const storage = storageModuleMock()
    storage.listFiles.mockImplementation(({ dir }: { dir: string }) =>
      ok(dir === ASSETS_DIR ? ['my cool image.png', 'clean.png'] : ['post.md'])
    )
    storage.readFile.mockImplementation(() => ok(Buffer.from(POST)))

    const [error, result] = await assetsEvalUseCase({
      dir: MODE_DIR,
      assets_dir: ASSETS_DIR,
      storageModule: storage
    })

    expect(error).toBeNull()
    expect(result?.assets).toEqual(['my cool image.png'])
    expect(result?.files).toEqual(['post.md'])
    expect(storage.writeFile).not.toHaveBeenCalled()
  })

  it('handle post read err', async () => {
    const storage = storageModuleMock()
    storage.listFiles.mockImplementation(({ dir }: { dir: string }) =>
      ok(dir === ASSETS_DIR ? ['my cool image.png'] : ['post.md', 'broken.md'])
    )
    storage.readFile.mockImplementation(({ filename }: { filename: string }) =>
      filename === 'post.md' ? ok(Buffer.from(POST)) : FSError()
    )

    const [error, result] = await assetsEvalUseCase({
      dir: MODE_DIR,
      assets_dir: ASSETS_DIR,
      storageModule: storage
    })

    expect(error).toBeNull()
    expect(result?.files).toEqual(['post.md'])
  })
})

describe('assetsSyncUseCase', () => {
  it('rename non-slug assets and rewrite tainted', async () => {
    const storage = storageModuleMock()
    storage.listFiles.mockImplementation(({ dir }: { dir: string }) =>
      ok(dir === ASSETS_DIR ? ['my cool image.png', 'clean.png'] : ['post.md'])
    )
    storage.readFile.mockImplementation(() => ok(Buffer.from(POST)))
    storage.writeFile.mockReturnValue(ok({ message: 'File written' }))

    const [error, result] = await assetsSyncUseCase({
      dir: MODE_DIR,
      assets_dir: ASSETS_DIR,
      storageModule: storage
    })

    expect(error).toBeNull()
    expect(result?.message).toBe('ok')
    expect(storage.renameFile).toHaveBeenCalledTimes(1)
    expect(storage.renameFile).toHaveBeenCalledWith(
      expect.objectContaining({
        from: join(ASSETS_DIR, 'my cool image.png'),
        to: join(ASSETS_DIR, 'my-cool-image.png')
      })
    )
    expect(storage.writeFile).toHaveBeenCalledTimes(1)
    const { dir, filename, content } = storage.writeFile.mock.calls[0][0]
    expect(dir).toBe(MODE_DIR)
    expect(filename).toBe('post.md')
    expect(content).toContain('my-cool-image.png')
  })

  it('non to rename', async () => {
    const storage = storageModuleMock()
    storage.listFiles.mockImplementation(({ dir }: { dir: string }) =>
      ok(dir === ASSETS_DIR ? ['clean.png'] : ['post.md'])
    )
    storage.readFile.mockImplementation(() => ok(Buffer.from(POST)))

    const [error] = await assetsSyncUseCase({
      dir: MODE_DIR,
      assets_dir: ASSETS_DIR,
      storageModule: storage
    })

    expect(error).toBeNull()
    expect(storage.renameFile).not.toHaveBeenCalled()
    expect(storage.writeFile).not.toHaveBeenCalled()
  })
})
