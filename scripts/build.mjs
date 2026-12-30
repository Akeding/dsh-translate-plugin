/**
 * Build the publishable artifacts with the TypeScript compiler API only:
 *   - lib/index.js, lib/prompt.js  (host half, ESM)
 *   - lib/client.js                (browser half, lazy-CJS factory for dsh-client-modules)
 *   - lib/types (type declarations)
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const libDir = join(root, 'lib')

const compilerBase = {
  target: ts.ScriptTarget.ES2022,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  esModuleInterop: true,
  strict: true,
  skipLibCheck: true,
  verbatimModuleSyntax: true,
  isolatedModules: true,
}

function formatDiagnostics(diagnostics) {
  return ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCurrentDirectory: () => root,
    getCanonicalFileName: fileName => fileName,
    getNewLine: () => '\n',
  })
}

function transpile(source, fileName, options) {
  const result = ts.transpileModule(source, {
    fileName,
    compilerOptions: { ...compilerBase, ...options },
    reportDiagnostics: true,
  })
  const errors = (result.diagnostics ?? []).filter(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error)
  if (errors.length > 0) throw new Error(formatDiagnostics(errors))
  return result.outputText
}

async function emitHost() {
  const files = ['index.ts', 'prompt.ts']
  for (const file of files) {
    const sourcePath = join(root, 'src', file)
    const source = await readFile(sourcePath, 'utf8')
    const code = transpile(source, sourcePath, { module: ts.ModuleKind.ESNext })
    await writeFile(join(libDir, file.replace(/\.ts$/, '.js')), code)
  }
}

/**
 * Wrap the CommonJS client output in the lazy-CJS loader envelope
 * `dsh-client-modules` expects: loading the bundle only registers a factory;
 * its body runs when the module is materialized.
 */
async function emitClient() {
  const sourcePath = join(root, 'src', 'client', 'index.tsx')
  const source = await readFile(sourcePath, 'utf8')
  const code = transpile(source, sourcePath, {
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.Node10,
    jsx: ts.JsxEmit.ReactJSX,
  })
  const wrapped = [
    `window.__ModuleLoader__.load({id:${JSON.stringify(pkg.name)},factory:require=>{`,
    `var module={exports:{}};var exports=module.exports;`,
    code,
    `return module.exports}});`,
    '',
  ].join('\n')
  await writeFile(join(libDir, 'client.js'), wrapped)
}

async function emitTypes() {
  const configFile = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile)
  if (configFile.error !== undefined) throw new Error(formatDiagnostics([configFile.error]))
  const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, root)
  const program = ts.createProgram(parsed.fileNames, {
    ...parsed.options,
    noEmit: false,
    declaration: true,
    emitDeclarationOnly: true,
    outDir: join(libDir, 'types'),
    rootDir: join(root, 'src'),
  })
  const emitResult = program.emit()
  const diagnostics = [
    ...ts.getPreEmitDiagnostics(program),
    ...emitResult.diagnostics,
  ].filter(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error)
  if (diagnostics.length > 0) throw new Error(formatDiagnostics(diagnostics))
}

await rm(libDir, { recursive: true, force: true })
await mkdir(libDir, { recursive: true })
await emitHost()
await emitClient()
await emitTypes()
console.log(`[build] ${pkg.name}: host, client and declarations written to ${relative(root, libDir)}`)
