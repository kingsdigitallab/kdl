import { describe, expect, it } from 'vitest'
import { batchMap, slugify } from '../src/utils/index.ts'

describe('batchMap', () => {
  it('split uneven', () => {
    expect(batchMap([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  })

  it('empty non fail', () => {
    expect(batchMap([], 10)).toEqual([])
  })
})

describe('slugify', () => {
  it('transform to slug', () => {
    expect(
      slugify('DiscouRSE: Developing digital Research Technical Professional (dRTP) leaders')
    ).toBe('discourse-developing-digital-research-technical-professional-drtp-leaders')
  })

  it('non standard chars', () => {
    expect(slugify('Arturo Guzmán Pérez')).toBe('arturo-guzman-perez')
  })
})
