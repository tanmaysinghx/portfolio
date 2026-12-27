import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = join(import.meta.dirname, '..');

/** Compiles one of the blog's self-contained TypeScript files to plain JS and imports it. */
async function loadBlogModule(file) {
  const source = await readFile(join(ROOT, 'src/app/features/blog', file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
  });
  // Inside node_modules so the compiled file can resolve its own imports, such as `marked`.
  const dir = join(ROOT, 'node_modules', '.cache', 'blog-prerender');
  const out = join(dir, basename(file, '.ts') + '.mjs');
  await mkdir(dir, { recursive: true });
  await writeFile(out, outputText);
  return import(`${pathToFileURL(out).href}?t=${Date.now()}`);
}

/** The app's own Markdown renderer, so build scripts render posts exactly like the browser does. */
export const loadRenderer = async () => (await loadBlogModule('markdown.ts')).renderMarkdown;

/** Topic names and descriptions, shared with the topic pages. */
export const loadTopics = () => loadBlogModule('topics.ts');
