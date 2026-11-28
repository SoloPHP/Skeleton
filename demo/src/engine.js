// Shared by the browser worker and the PHP.wasm integration tests.
export function mountApplication(php, files) {
  for (const [path, content] of Object.entries(files)) {
    if (!path.startsWith("/app/") || path.split("/").includes(".."))
      throw new Error("Invalid application bundle path");
    php.mkdir(path.slice(0, path.lastIndexOf("/")));
    php.writeFile(path, content);
  }
  for (const directory of ["database", "logs", "cache"])
    php.mkdir(`/app/storage/${directory}`);
}

export async function request(php, input) {
  if (
    !["GET", "POST", "PATCH", "DELETE", "PUT", "OPTIONS"].includes(input.method)
  )
    throw new Error("Unsupported method");
  if (
    typeof input.path !== "string" ||
    !input.path.startsWith("/") ||
    input.path.startsWith("//") ||
    input.path.length > 2048
  ) {
    throw new Error("Use an API path such as /tasks");
  }
  if (
    input.body != null &&
    (typeof input.body !== "string" || input.body.length > 65536)
  )
    throw new Error("Body must be text, up to 64 KB");
  php.writeFile("/request.json", JSON.stringify(input));
  const started = performance.now();
  const output = await php.run({ scriptPath: "/app/demo/php/bridge.php" });
  if (output.exitCode !== 0 || output.errors)
    throw new Error(output.errors || `PHP exited with ${output.exitCode}`);
  return {
    status: output.httpStatusCode,
    headers: output.headers,
    body: output.text,
    duration: performance.now() - started,
  };
}

export async function seed(php) {
  for (const task of [
    { title: "Explore the request pipeline", done: true },
    {
      title: "Try nested input",
      subtasks: ["Write the code", { title: "Read the docs", done: true }],
    },
    { title: "Ship something small" },
  ]) {
    const result = await request(php, {
      method: "POST",
      path: "/tasks",
      body: JSON.stringify(task),
    });
    if (result.status !== 201)
      throw new Error(`Demo setup failed: ${result.body}`);
  }
  return request(php, { method: "GET", path: "/__demo/inspect" });
}
