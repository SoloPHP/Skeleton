import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PHP, loadPHPRuntime } from "@php-wasm/universal";
import { getPHPLoaderModule } from "@php-wasm/node-8-4";
import { mountApplication, request, seed } from "../src/engine.js";

const files = JSON.parse(
  await readFile(new URL("../public/app-files.json", import.meta.url), "utf8"),
);
const data = (response) => JSON.parse(response.body).data;
const loader =
  process.env.PHP_WASM_MODE === "asyncify"
    ? () =>
        import(
          new URL(
            "./asyncify/php_8_4.js",
            import.meta.resolve("@php-wasm/node-8-4"),
          )
        )
    : getPHPLoaderModule;
let php;
before(async () => {
  php = new PHP(await loadPHPRuntime(await loader()));
  mountApplication(php, files);
  await seed(php);
});
after(() => php?.exit());
const call = (method, path, body) =>
  request(php, {
    method,
    path,
    ...(body === undefined
      ? {}
      : { body: typeof body === "string" ? body : JSON.stringify(body) }),
  });

test("seed runs the real migrations and keeps SQLite between requests", async () => {
  const result = await call("GET", "/tasks");
  assert.equal(result.status, 200);
  assert.equal(data(result).length, 3);
  assert.match(result.headers["content-type"][0], /application\/json/);
  assert.match(result.headers["x-powered-by"][0], /PHP\/8\.4/);
});
test("CRUD, generated UUID, emitter headers, partial input and deletion", async () => {
  const created = await call("POST", "/tasks", {
    title: "Integration task",
    uuid: "untrusted",
    subtasks: ["Child"],
  });
  assert.equal(created.status, 201);
  const task = data(created);
  assert.match(task.uuid, /^[a-f0-9-]{36}$/);
  assert.deepEqual(task.subtasks, [{ title: "Child", done: false }]);
  assert.deepEqual(created.headers.location, [`/tasks/${task.id}`]);
  const changed = await call("PATCH", `/tasks/${task.id}`, { done: true });
  assert.equal(changed.status, 200);
  assert.equal(data(changed).title, task.title);
  assert.equal(data(changed).done, true);
  assert.deepEqual(data(changed).subtasks, task.subtasks);
  const removed = await call("DELETE", `/tasks/${task.id}`);
  assert.equal(removed.status, 204);
  assert.equal(removed.body, "");
  assert.equal((await call("GET", `/tasks/${task.id}`)).status, 404);
});
test("field validation and uniqueness reject writes without changing SQLite", async () => {
  const before = data(await call("GET", "/tasks"));
  const invalid = await call("POST", "/tasks", { title: "", done: "perhaps" });
  assert.equal(invalid.status, 422);
  assert.ok(JSON.parse(invalid.body).fields.title);
  assert.ok(JSON.parse(invalid.body).fields.done);
  assert.equal(
    (await call("POST", "/tasks", { title: before[0].title })).status,
    422,
  );
  assert.deepEqual(data(await call("GET", "/tasks")), before);
});
test("nested strings and object DTOs receive defaults", async () => {
  const result = await call("POST", "/tasks", {
    title: "Integration hierarchy",
    subtasks: ["First", { title: "Second", done: true }],
  });
  assert.equal(result.status, 201);
  assert.deepEqual(data(result).subtasks, [
    { title: "First", done: false },
    { title: "Second", done: true },
  ]);
  assert.equal(
    (
      await call("POST", "/tasks", {
        title: "Bad nested",
        subtasks: [{ title: "" }],
      })
    ).status,
    422,
  );
});
test("query casting, filtering and pagination use the repository", async () => {
  const result = await call("GET", "/tasks?done=false&sort=title&per_page=1");
  assert.equal(result.status, 200);
  assert.equal(data(result).length, 1);
  assert.equal(data(result)[0].done, false);
  assert.ok(JSON.parse(result.body).meta.pagination.total >= 2);
  const match = await call("GET", "/tasks?q=Integration%20hierarchy");
  assert.equal(data(match).length, 1);
  assert.equal(data(match)[0].title, "Integration hierarchy");
});
test("schema is generated from the real DTO attributes", async () => {
  const response = await call("GET", "/tasks/schema");
  assert.equal(response.status, 200);
  assert.match(response.body, /title/);
  assert.match(response.body, /subtasks/);
});
test("router 404 / 405 and malformed JSON are real middleware responses", async () => {
  assert.equal((await call("GET", "/tasks/007")).status, 404);
  const result = await call("PUT", "/tasks");
  assert.equal(result.status, 405);
  assert.match(result.headers.allow.join(", "), /GET/);
  assert.equal((await call("POST", "/tasks", "{broken")).status, 400);
});
test("inspection shows real container identity, typed environment and SQLite rows", async () => {
  const result = data(await call("GET", "/__demo/inspect"));
  assert.equal(result.container.same_instance, true);
  assert.equal(
    result.container.controller,
    "App\\Modules\\Task\\TaskController",
  );
  assert.equal(result.environment.APP_DEBUG, false);
  assert.equal(result.environment.DB_DRIVER, "pdo_sqlite");
  assert.ok(result.database.length >= 3);
  assert.ok(result.packages["solophp/input"]);
});
test("logger writes a real record to the virtual file", async () => {
  const result = data(await call("POST", "/__demo/log"));
  assert.match(result.log, /Hello from Solo Logger/);
  assert.match(
    php.readFileAsText("/app/storage/logs/demo.log"),
    /Hello from Solo Logger/,
  );
});
test("focused package endpoints return readable results", async () => {
  assert.equal(
    data(await call("GET", "/__demo/container")).same_instance,
    true,
  );
  assert.equal(data(await call("GET", "/__demo/environment")).APP_DEBUG, false);
});
test("another runtime has its own database and reset recreates seed data", async () => {
  const other = new PHP(await loadPHPRuntime(await loader()));
  try {
    mountApplication(other, files);
    await seed(other);
    assert.equal(
      data(await request(other, { method: "GET", path: "/tasks" })).length,
      3,
    );
    assert.equal(
      data(
        await request(other, {
          method: "GET",
          path: "/tasks?q=Integration%20hierarchy",
        }),
      ).length,
      0,
    );
    assert.equal(
      data(await request(other, { method: "GET", path: "/__demo/inspect" }))
        .log,
      "",
    );
  } finally {
    other.exit();
  }
});
test("bundle excludes workstation config, runtime data and development tooling", () => {
  assert.equal(
    Object.keys(files)
      .filter((path) => /\/\.env/.test(path))
      .join(),
    "/app/.env",
  );
  assert.equal(
    Object.keys(files).some((path) =>
      /\/(storage|tests|\.git|phpunit|phpstan)\//.test(path),
    ),
    false,
  );
  assert.equal(files["/app/.env"].includes("DB_PASSWORD"), false);
  assert.ok(files["/app/vendor/autoload.php"]);
});
test("transport rejects URLs and oversized payloads", async () => {
  await assert.rejects(call("GET", "https://example.com"), /API path/);
  await assert.rejects(call("POST", "/tasks", "x".repeat(65537)), /64 KB/);
});
