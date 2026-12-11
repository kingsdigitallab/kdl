import { err, ok } from '../utils/errors.ts'
import { getOrganisationRepository } from './repository.ts'

export const organisationGetFundersUseCase = ({ dir }: { dir: string }) => {
  const [errors, data] = getOrganisationRepository().readOrganisations({ dir })
  if (errors !== null) {
    return err(errors)
  }
  return ok(data.filter((org) => org && org.metadata.tags.includes('organisations')))
}

export const organisationGetDepartments = ({ dir }: { dir: string }) => {
  const [errors, data] = getOrganisationRepository().readOrganisations({ dir })
  if (errors !== null) {
    return err(errors)
  }
  return ok(data.filter((org) => org && org.metadata.tags.includes('departments')))
}
