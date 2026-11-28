import "./style.css";
import { createRuntime } from "./runtime.js";
import { lessons } from "./lessons.js";
import { describeResult } from "./lesson-results.js";
import { createRequestFlow } from "./request-flow.js";

const $ = (id) => document.getElementById(id);
const runtime = createRuntime();
const flow = createRequestFlow($("request-flow"));
let lesson = lessons[0];
let ready = false;
let busy = false;
let taskQuery = "";
let practiceTask = 1;
let lastResponse;
let selectedTab = "response";
let filesPromise;

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function setBusy(value) {
  busy = value;
  const disabled = busy || !ready;
  for (const id of [
    "lesson-fields",
    "request-fields",
    "new-title",
    "add-button",
    "search",
    "search-button",
  ]) {
    $(id).disabled = disabled;
  }
  $("task-list")
    .querySelectorAll("button, input")
    .forEach((control) => {
      control.disabled = disabled;
    });
  $("scenarios")
    .querySelectorAll("button")
    .forEach((button) => {
      button.disabled = busy && ready;
    });
  $("lesson-picker").disabled = busy && ready;
  $("reset").disabled = busy;
  $("try").textContent = busy ? "Working…" : lesson.button;
}

function field(name, label, value, options = {}) {
  const wrapper = element("div", undefined, "field");
  const id = `lesson-${name}`;
  const caption = element("label", label);
  caption.htmlFor = id;
  const control = element(
    options.choices ? "select" : options.multiline ? "textarea" : "input",
  );
  control.id = id;
  if (options.choices) {
    for (const [key, text] of options.choices) {
      const option = element("option", text);
      option.value = key;
      control.append(option);
    }
  } else {
    control.maxLength = options.maxLength ?? (options.multiline ? 2000 : 255);
    if (options.multiline) control.rows = 3;
  }
  control.value = value;
  wrapper.append(caption, control);
  return wrapper;
}

function lessonControls() {
  const title = lesson.body?.title ?? "";
  switch (lesson.kind) {
    case "create":
      return [field("title", "Task title", title)];
    case "validation":
      return [
        field("title", "Task title", title),
        field("done", "Task status", "perhaps", {
          choices: [
            ["perhaps", "Maybe (invalid)"],
            ["false", "Not done"],
            ["true", "Done"],
          ],
        }),
      ];
    case "nested":
      return [
        field("title", "Task title", title),
        field(
          "subtasks",
          "Subtasks (one per line)",
          lesson.body.subtasks
            .map((subtask) =>
              typeof subtask === "string" ? subtask : subtask.title,
            )
            .join("\n"),
          { multiline: true },
        ),
      ];
    case "filters": {
      const params = new URLSearchParams(lesson.path.split("?")[1]);
      return [
        field("query", "Title contains", params.get("q") ?? "", {
          maxLength: 100,
        }),
        field("done", "Task status", params.get("done") ?? "", {
          choices: [
            ["", "Any status"],
            ["false", "Not done"],
            ["true", "Done"],
          ],
        }),
      ];
    }
    case "routing":
      return [
        field("route", "Task URL", lesson.path, {
          choices: [
            ["/tasks/007", "/tasks/007 (leading zeros)"],
            ["/tasks/1", "/tasks/1"],
          ],
        }),
      ];
    default:
      return [];
  }
}

function requestForLesson() {
  const { method, path, kind } = lesson;
  const input = { method, path };
  const value = (name) => $(`lesson-${name}`).value;
  if (kind === "create" || kind === "validation" || kind === "nested") {
    const body = { title: value("title") };
    if (kind === "validation") {
      const done = value("done");
      body.done = done === "perhaps" ? done : done === "true";
    }
    if (kind === "nested")
      body.subtasks = value("subtasks")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    input.body = JSON.stringify(body);
  } else if (kind === "filters") {
    const params = new URLSearchParams(path.split("?")[1]);
    for (const [key, entry] of [
      ["q", value("query").trim()],
      ["done", value("done")],
    ]) {
      if (entry) params.set(key, entry);
      else params.delete(key);
    }
    input.path = `/tasks?${params}`;
  } else if (kind === "routing") {
    input.path = value("route");
  }
  return input;
}

function showLessonResult(destination, result) {
  const content = document.createDocumentFragment();
  if (result.title)
    content.append(element("strong", result.title, "result-title"));
  if (result.detail)
    content.append(element("p", result.detail, "result-detail"));
  if (result.items?.length) {
    const list = element("dl", undefined, "result-items");
    for (const { label, value } of result.items) {
      list.append(element("dt", label), element("dd", value));
    }
    content.append(list);
  }
  destination.dataset.tone = result.tone ?? "";
  destination.replaceChildren(content);
  destination.hidden = false;
}

function setRequestEditor(input) {
  $("method").value = input.method;
  $("path").value = input.path;
  $("body").value = input.body ? pretty(input.body) : "";
  syncBodyVisibility();
}

function choose(next) {
  if (busy && ready) return;
  lesson = next;
  $("experiment-title").textContent = lesson.title;
  $("experiment-description").textContent = lesson.description;
  $("instruction").textContent = lesson.instruction;
  $("request-status").hidden = true;
  $("try").textContent = lesson.button;
  $("fix").hidden = true;
  $("controls").replaceChildren(...lessonControls());
  $("lesson-picker").value = lesson.id;
  $("scenarios")
    .querySelectorAll("button")
    .forEach((button) => {
      button.setAttribute(
        "aria-current",
        String(button.dataset.lesson === lesson.id),
      );
    });
  flow.show(lesson);
  showLessonResult($("lesson-result"), { detail: lesson.expected });
  setRequestEditor(requestForLesson());
  lastResponse = undefined;
  renderInspector();
}

for (const item of lessons) {
  const button = element("button", item.shortTitle, "scenario");
  button.type = "button";
  button.dataset.lesson = item.id;
  button.addEventListener("click", () => choose(item));
  $("scenarios").append(button);
  const option = element("option", item.shortTitle);
  option.value = item.id;
  $("lesson-picker").append(option);
}
$("lesson-picker").addEventListener("change", () => {
  choose(lessons.find((item) => item.id === $("lesson-picker").value));
  $("lesson-picker").value = lesson.id;
});

function pretty(body) {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

function syncBodyVisibility() {
  const hide = ["GET", "DELETE", "OPTIONS"].includes($("method").value);
  $("request-fields").classList.toggle("no-body", hide);
  $("body").disabled = hide;
}

function bundleFiles() {
  filesPromise ??= fetch(
    new URL(`${import.meta.env.BASE_URL}app-files.json`, document.baseURI),
  )
    .then((res) => {
      if (!res.ok)
        throw new Error(`Could not load the PHP source (${res.status}).`);
      return res.json();
    })
    .catch((error) => {
      filesPromise = undefined;
      throw error;
    });
  return filesPromise;
}

async function renderInspector() {
  if (!$("technical").open) return;
  const response = lastResponse?.response;
  const request = lastResponse?.input;
  $("response-route").textContent = request
    ? `${request.method} ${request.path}`
    : "No request yet";
  $("response-meta").textContent = response
    ? `${response.status} · ${Math.round(response.duration)} ms`
    : "";
  $("headers-details").hidden = selectedTab !== "response" || !response;
  $("headers").textContent = Object.entries(response?.headers ?? {})
    .map(([key, values]) => `${key}: ${[].concat(values).join(", ")}`)
    .join("\n");
  $("inspector-panel").scrollTop = 0;
  if (selectedTab === "response") {
    $("inspector-caption").textContent = "Response from PHP";
    $("output").textContent = response
      ? pretty(response.body) || "(empty response body)"
      : "Run an example to see its response here.";
    $("copy").disabled = !response;
    return;
  }
  if (selectedTab === "database") {
    $("inspector-caption").textContent = "SQLite rows (up to 100)";
    return;
  }
  const source = lesson.source;
  $("inspector-caption").textContent = source;
  $("output").textContent = "Loading PHP source…";
  $("copy").disabled = true;
  try {
    const files = await bundleFiles();
    if (selectedTab !== "source" || lesson.source !== source) return;
    $("output").textContent = files[`/app/${source}`] ?? "Source unavailable.";
    $("copy").disabled = !files[`/app/${source}`];
  } catch (error) {
    if (selectedTab === "source" && lesson.source === source)
      $("output").textContent = error.message;
  }
}

let databaseRows;
function showDatabase() {
  if (!$("technical").open || selectedTab !== "database") return;
  $("output").textContent = databaseRows
    ? JSON.stringify(databaseRows, null, 2)
    : "Loading database rows…";
  $("copy").disabled = !databaseRows;
}

async function refreshDatabase() {
  if (!ready || !$("technical").open || selectedTab !== "database") return;
  try {
    const response = await runtime.request({
      method: "GET",
      path: "/__demo/inspect",
    });
    if (response.status !== 200)
      throw new Error("Could not read the database.");
    databaseRows = JSON.parse(response.body).data.database;
    showDatabase();
  } catch (error) {
    if (selectedTab === "database") $("output").textContent = error.message;
  }
}

const tabs = [...document.querySelectorAll("[data-tab]")];
function selectTab(tab) {
  selectedTab = tab.dataset.tab;
  for (const button of tabs) {
    button.setAttribute("aria-selected", String(button === tab));
    button.tabIndex = button === tab ? 0 : -1;
  }
  $("inspector-panel").setAttribute("aria-labelledby", tab.id);
  renderInspector();
  showDatabase();
  void refreshDatabase();
}
for (const tab of tabs) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    const index = tabs.indexOf(tab);
    const positions = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!(event.key in positions)) return;
    event.preventDefault();
    const next = tabs[positions[event.key]];
    selectTab(next);
    next.focus();
  });
}
$("technical").addEventListener("toggle", () => {
  renderInspector();
  showDatabase();
  void refreshDatabase();
});

function createTaskRow(task) {
  const row = element("li", undefined, `task${task.done ? " done" : ""}`);
  const checkbox = element("input");
  checkbox.type = "checkbox";
  checkbox.checked = task.done;
  checkbox.setAttribute(
    "aria-label",
    `Mark ${task.title} ${task.done ? "not done" : "done"}`,
  );
  checkbox.addEventListener("change", async () => {
    const result = await execute(
      {
        method: "PATCH",
        path: `/tasks/${task.id}`,
        body: JSON.stringify({ done: checkbox.checked }),
      },
      "task-update",
      $("board-status"),
    );
    if (!result || result.status >= 400) checkbox.checked = task.done;
  });
  const title = element("div", task.title, "task-text");
  if (task.subtasks.length)
    title.append(element("small", `${task.subtasks.length} subtasks`));
  const rename = element("button", "Rename", "quiet");
  rename.type = "button";
  rename.setAttribute("aria-label", `Rename ${task.title}`);
  rename.addEventListener("click", () => {
    const form = element("form", undefined, "rename-form");
    const input = element("input");
    input.value = task.title;
    input.required = true;
    input.maxLength = 255;
    input.setAttribute("aria-label", "Task title");
    const save = element("button", "Save", "secondary");
    save.type = "submit";
    const cancel = element("button", "Cancel", "quiet");
    cancel.type = "button";
    cancel.addEventListener("click", () => {
      form.replaceWith(title);
      rename.hidden = false;
      rename.focus();
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      execute(
        {
          method: "PATCH",
          path: `/tasks/${task.id}`,
          body: JSON.stringify({ title: input.value }),
        },
        "task-update",
        $("board-status"),
      );
    });
    form.append(input, save, cancel);
    title.replaceWith(form);
    rename.hidden = true;
    input.select();
  });
  const remove = element("button", "Delete", "quiet remove");
  remove.type = "button";
  remove.setAttribute("aria-label", `Delete ${task.title}`);
  remove.addEventListener("click", () =>
    execute(
      { method: "DELETE", path: `/tasks/${task.id}` },
      "task-delete",
      $("board-status"),
    ),
  );
  row.append(checkbox, title, rename, remove);
  return row;
}

function listInput(query) {
  return {
    method: "GET",
    path: `/tasks?${new URLSearchParams({ per_page: 100, q: query })}`,
  };
}

function showTasks(response) {
  if (response.status !== 200)
    throw new Error("Could not load the task list. Try a shorter search.");
  const { data, meta } = JSON.parse(response.body);
  $("task-count").textContent = String(meta.pagination.total);
  const list = element("ul", undefined, "task-list");
  list.append(...data.map(createTaskRow));
  $("task-list").replaceChildren(
    data.length
      ? list
      : element("p", "No tasks match. Clear the search or add a task.", "hint"),
  );
}

async function execute(input, kind, destination, { search } = {}) {
  if (!ready || busy) return;
  $("notice").hidden = true;
  setBusy(true);
  const syncEditor = kind !== "custom";
  if (syncEditor) setRequestEditor(input);
  try {
    const response = await runtime.request(input);
    lastResponse = { response, input };
    const summary = describeResult(kind, response, input);
    if (destination === $("board-status") && response.status < 400) {
      delete summary.items;
      delete summary.detail;
    }
    showLessonResult(destination, summary);
    if (destination === $("lesson-result"))
      flow.finish(input, response, summary);
    if (kind === "validation") {
      const fields =
        response.status === 422 ? JSON.parse(response.body).fields : {};
      const canFill =
        fields?.title?.some(({ rule }) => rule === "required") ||
        fields?.done?.some(({ rule }) => rule === "boolean");
      const duplicate = fields?.title?.some(({ rule }) => rule === "unique");
      $("fix").hidden = !canFill || duplicate;
    }
    renderInspector();
    if (search !== undefined && response.status === 200) {
      taskQuery = search;
      showTasks(response);
    } else if (input.method !== "GET" && response.status < 300) {
      databaseRows = undefined;
      showTasks(await runtime.request(listInput(taskQuery)));
      await refreshDatabase();
    }
    return response;
  } catch (error) {
    showLessonResult(destination, {
      title: "Something went wrong",
      detail: error.message,
      tone: "error",
    });
  } finally {
    setBusy(false);
  }
}

$("lesson-form").addEventListener("submit", (event) => {
  event.preventDefault();
  execute(requestForLesson(), lesson.kind, $("lesson-result"));
});
$("fix").addEventListener("click", () => {
  const title = $("lesson-title");
  title.value = title.value.trim() || `Review the task list ${practiceTask++}`;
  $("lesson-done").value = "false";
  $("fix").hidden = true;
  title.focus();
});
$("add-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const response = await execute(
    {
      method: "POST",
      path: "/tasks",
      body: JSON.stringify({ title: $("new-title").value }),
    },
    "create",
    $("board-status"),
  );
  if (response?.status === 201) $("new-title").value = "";
});
$("search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const search = $("search").value.trim();
  execute(listInput(search), "filters", $("board-status"), { search });
});
$("method").addEventListener("change", syncBodyVisibility);
$("request-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = { method: $("method").value, path: $("path").value };
  if (!$("body").disabled && $("body").value) input.body = $("body").value;
  execute(input, "custom", $("request-status"));
  selectTab(tabs[0]);
});
$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("output").textContent);
    $("copy-status").textContent = "Copied to clipboard.";
    $("copy").textContent = "Copied";
    setTimeout(() => {
      $("copy").textContent = "Copy";
    }, 1400);
  } catch {
    $("copy-status").textContent =
      "Clipboard unavailable. Select the text to copy it.";
  }
});

async function start() {
  ready = false;
  setBusy(true);
  $("notice").hidden = true;
  $("board-status").hidden = true;
  $("request-status").hidden = true;
  $("runtime-status").className = "";
  $("runtime-status").textContent = "Starting PHP…";
  $("reset").textContent = "Reset demo";
  $("search").value = "";
  $("new-title").value = "";
  $("task-count").textContent = "";
  $("task-list").replaceChildren(element("p", "Loading sample tasks…", "hint"));
  taskQuery = "";
  practiceTask = 1;
  databaseRows = undefined;
  choose(lessons[0]);
  try {
    const initial = await runtime.init();
    const { php, database } = JSON.parse(initial.body).data;
    databaseRows = database;
    showTasks(await runtime.request(listInput("")));
    ready = true;
    $("runtime-status").textContent = `PHP ${php} ready`;
    $("runtime-status").className = "ready";
    showDatabase();
  } catch (error) {
    $("notice").textContent = `The demo could not start. ${error.message}`;
    $("notice").hidden = false;
    $("runtime-status").textContent = "Unable to start";
    $("reset").textContent = "Retry";
  } finally {
    setBusy(false);
  }
}
$("reset").addEventListener("click", start);
window.addEventListener("pagehide", () => runtime.dispose());
window.addEventListener("pageshow", (event) => {
  if (event.persisted) start();
});
start();
