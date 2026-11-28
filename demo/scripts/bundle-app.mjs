import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const files = {};
// Explicit inputs only: never ship the developer's .env, storage, tests or credentials.
async function collect(directory, accept) {
  for (const entry of await readdir(resolve(root, directory), {
    withFileTypes: true,
  })) {
    const path = `${directory}/${entry.name}`;
    if (entry.isSymbolicLink())
      throw new Error(`Refusing to bundle symlink: ${path}`);
    if (entry.isDirectory()) {
      if (
        ![".git", "tests", "Tests", "test", "docs", "bin"].includes(entry.name)
      )
        await collect(path, accept);
    } else if (accept(path)) {
      files[`/app/${path}`] = await readFile(resolve(root, path), "utf8");
    }
  }
}

await collect("src", (p) => p.endsWith(".php"));
await collect("config", (p) => p.endsWith(".php"));
await collect("database/migrations", (p) => p.endsWith(".php"));
await collect("demo/php", (p) => p.endsWith(".php"));
const installed = JSON.parse(
  await readFile(resolve(root, "vendor/composer/installed.json"), "utf8"),
);
if (installed.dev)
  throw new Error(
    "Build with production dependencies: composer install --no-dev first.",
  );
await collect(
  "vendor/composer",
  (p) => p.endsWith(".php") || p.endsWith("/LICENSE"),
);
files["/app/vendor/autoload.php"] = await readFile(
  resolve(root, "vendor/autoload.php"),
  "utf8",
);
let notices = "SoloPHP Skeleton demo — third-party notices\n\n";
for (const pkg of installed.packages) {
  const path = relative(
    root,
    resolve(root, "vendor/composer", pkg["install-path"]),
  );
  if (!path.startsWith("vendor/") || path.includes(".."))
    throw new Error(`Invalid package path: ${path}`);
  await collect(
    path,
    (p) =>
      p.endsWith(".php") || /\/(LICENSE|COPYING|NOTICE)(\.[^/]*)?$/i.test(p),
  );
  notices += `${pkg.name} ${pkg.version}\nLicense: ${(pkg.license ?? []).join(", ")}\nSource: ${pkg.source?.url ?? ""}\n`;
  for (const [file, content] of Object.entries(files)) {
    if (
      file.startsWith(`/app/${path}/`) &&
      /\/(LICENSE|COPYING|NOTICE)(\.[^/]*)?$/i.test(file)
    )
      notices += `${content}\n`;
  }
  notices += "\n";
}
files["/app/.env"] = [
  'APP_NAME="Solo Playground"',
  "APP_ENV=local",
  "APP_DEBUG=false",
  "APP_TIMEZONE=UTC",
  "DB_DRIVER=pdo_sqlite",
  "DB_PATH=storage/database/demo.sqlite",
  "LOG_LEVEL=info",
  "LOG_FILE=storage/logs/demo.log",
  "",
].join("\n");
const packages = Object.fromEntries(
  installed.packages.map((p) => [p.name, p.version]),
);
files["/app/demo/packages.json"] = JSON.stringify(packages);
files["/app/LICENSE"] = await readFile(resolve(root, "LICENSE"), "utf8");
// Keep notices for the browser runtime and its production dependency tree.
const seen = new Set();
async function npmNotices(name) {
  if (seen.has(name)) return;
  seen.add(name);
  const path = resolve(root, "demo/node_modules", name);
  const pkg = JSON.parse(await readFile(resolve(path, "package.json"), "utf8"));
  notices += `\n${name} ${pkg.version}\nLicense: ${pkg.license}\n`;
  if (pkg.repository)
    notices += `Source: ${typeof pkg.repository === "string" ? pkg.repository : pkg.repository.url}\n`;
  if (pkg.gitHead) notices += `Source revision: ${pkg.gitHead}\n`;
  for (const file of await readdir(path)) {
    if (/^(LICENSE|COPYING|NOTICE)(\.[^/]*)?$/i.test(file))
      notices += (await readFile(resolve(path, file), "utf8")) + "\n";
  }
  for (const dependency of Object.keys(pkg.dependencies ?? {}))
    await npmNotices(dependency);
}
await npmNotices("@php-wasm/web-8-4");
await mkdir(resolve(root, "demo/public"), { recursive: true });
await writeFile(
  resolve(root, "demo/public/app-files.json"),
  JSON.stringify(files),
);
await writeFile(resolve(root, "demo/public/THIRD-PARTY-NOTICES.txt"), notices);
console.log(
  `Bundled ${Object.keys(files).length} application/dependency files (${(JSON.stringify(files).length / 1024 / 1024).toFixed(1)} MB).`,
);
