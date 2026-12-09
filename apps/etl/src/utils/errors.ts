type ErrCLI = {
  message: string
}
type UnauthorisedError = { reason: 'Unauthorised'; message?: string }
type FSError = { reason: 'Filesystem error'; message?: string }
type FileError = { reason: 'File error'; message?: string }
type InputError = { reason: 'Input error'; message?: string }
type APIError = { reason: 'API error'; message?: string; error: unknown }
type MissingIdError = { reason: 'Missing ID'; message?: string }
type UnexpectedError = { reason: 'Unexpected'; error: unknown }
type InvalidDataError = {
  reason: 'Invalid Data'
  message: string
}

export type ErrTypes =
  | UnauthorisedError
  | UnexpectedError
  | MissingIdError
  | FSError
  | FileError
  | InputError
  | APIError
  | InvalidDataError

export type Result<T, E extends ErrTypes> = [E, null] | [null, T]

export const ok: <T>(data: T) => Result<T, never> = (x) => [null, x]
export const err: <T extends ErrTypes>(err: T) => Result<never, T> = (x) => [x, null]
export const errFmtCLI = (err: ErrTypes): [number, ErrCLI] => {
  if (err.reason === 'Unauthorised')
    return [1, { message: err.message ?? `You're not allowed to perform this action.` }]
  if (err.reason === 'Missing ID')
    return [2, { message: err.message ?? `You need to provide an ID.` }]
  if (err.reason === 'Filesystem error')
    return [
      3,
      {
        message: err.message ?? `File does not exist.`
      }
    ]
  if (err.reason === 'API error') {
    return [4, { message: err.message ?? `There's been an issue accessing the API` }]
  }
  if (err.reason === 'Input error') {
    return [5, { message: err.message ?? `Please verify you have provided the right input data` }]
  }
  if (err.reason === 'Invalid Data') {
    return [6, { message: err.message ?? `Data is invalid` }]
  }
  if (err.reason === 'File error') {
    return [7, { message: err.message ?? `There's been a IO error - file` }]
  }
  if (err.reason === 'Unexpected')
    return [500, { message: `This shouldn't have happened, please try again.` }]
  return [500, { message: `This shouldn't have happened, please try again.` }]
}
