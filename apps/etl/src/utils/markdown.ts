import prettier from 'prettier'
import * as prettierPluginSortImports from 'prettier-plugin-sort-imports'
import { err, ok } from './errors.ts'
/**
 * Format markdown content using Prettier
 */
export const formatMarkdown = async ({ content }: { content: string }) => {
  try {
    const formatted = await prettier.format(content, {
      useTabs: true,
      tabWidth: 2,
      singleQuote: false,
      trailingComma: 'all',
      arrowParens: 'always',
      printWidth: 120,
      parser: 'markdown',
      plugins: [prettierPluginSortImports]
    })
    return ok(formatted)
  } catch (error) {
    return err({
      reason: 'File error',
      message: `Failed to format markdown with Prettier: ${error}`
    })
  }
}
