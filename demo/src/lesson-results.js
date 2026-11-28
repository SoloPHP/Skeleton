// Interpret observed responses only. Callers render these strings as text.
function decode(value) {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function display(value) {
  if (typeof value === "string") return value;
  return JSON.stringify(value) ?? "—";
}

function header(headers, name) {
  const value = Object.entries(headers ?? {}).find(
    ([key]) => key.toLowerCase() === name.toLowerCase(),
  )?.[1];
  return value === undefined ? "" : [].concat(value).join(", ");
}

function fieldName(path) {
  const labels = {
    title: "Task title",
    done: "Task status",
    q: "Title contains",
    subtasks: "Subtasks",
  };
  return (
    labels[path] ??
    path.replace(
      /^subtasks\.(\d+)\./,
      (_, index) => `Subtask ${Number(index) + 1} · `,
    )
  );
}

function validationMessage(failure) {
  const rule = failure?.rule;
  const messages = {
    required: "Enter a value.",
    filled: "A supplied value cannot be empty.",
    unique: "Another task already uses this title. Choose a different title.",
    boolean: "Choose Done or Not done.",
    string: "Use text for this field.",
    array: "Use a list with the expected structure.",
    integer: "Use a whole number.",
    max: "The value exceeds the allowed length or item count.",
    min: "The value is shorter than the allowed length.",
    min_value: "The number is below the allowed minimum.",
    max_value: "The number exceeds the allowed maximum.",
    in: "Choose one of the allowed values.",
  };
  return (
    messages[rule] ?? `Validation rule failed: ${rule ?? display(failure)}.`
  );
}

function failureResult(result, payload, input) {
  if (
    result.status === 422 &&
    payload?.fields &&
    typeof payload.fields === "object"
  ) {
    const items = Object.entries(payload.fields).map(([field, errors]) => ({
      label: fieldName(field),
      value: [].concat(errors).map(validationMessage).join(" "),
    }));
    const duplicate = Object.values(payload.fields).some((errors) =>
      [].concat(errors).some((error) => error?.rule === "unique"),
    );
    return {
      title: duplicate
        ? "That title is already taken"
        : "Validation caught the problem",
      detail: duplicate
        ? "Choose a different title and try again."
        : "The task wasn’t saved. Correct the fields below and try again.",
      tone: "warning",
      items,
    };
  }
  if (result.status === 404) {
    return {
      title: "No matching resource",
      detail: `The API returned 404 for ${input.method} ${input.path}. The path may not match a route, or the requested record may not exist.`,
      tone: "warning",
      items: [{ label: "Error code", value: payload?.error ?? "NOT_FOUND" }],
    };
  }
  if (result.status === 405) {
    const allowed = header(result.headers, "allow");
    return {
      title: "This method is not allowed",
      detail: `The API returned 405: ${input.method} is not supported for this path.`,
      tone: "warning",
      items: allowed ? [{ label: "Allowed methods", value: allowed }] : [],
    };
  }
  const errors = {
    400: [
      "The request could not be read",
      "Check the JSON syntax and request path, then try again.",
    ],
    409: [
      "The write conflicts with existing data",
      "Choose a different title and try again.",
    ],
    415: [
      "The API expected JSON",
      "Supply a JSON body for this write request.",
    ],
  };
  const [title, detail] = errors[result.status] ?? [
    "The request was not completed",
    "Inspect the response details below to see what the PHP application returned.",
  ];
  return {
    title,
    detail: `HTTP ${result.status}. ${detail}`,
    tone: result.status >= 500 ? "error" : "warning",
    items: payload?.error
      ? [{ label: "Error code", value: display(payload.error) }]
      : [],
  };
}

function taskItems(task) {
  return [
    { label: "Title", value: task.title },
    { label: "Task ID", value: display(task.id) },
    { label: "Status", value: task.done ? "Done" : "Not done" },
    ...(task.uuid ? [{ label: "Generated UUID", value: task.uuid }] : []),
  ];
}

export function describeResult(kind, result, input) {
  const payload = decode(result.body);
  const data = payload?.data;
  const sent = decode(input.body);
  if (
    kind === "routing" &&
    result.status === 404 &&
    input.path === "/tasks/007"
  ) {
    return {
      title: "Router rejected the address",
      detail:
        "Task addresses use numbers without leading zeros. Try /tasks/1 to compare.",
      tone: "warning",
    };
  }
  if (result.status >= 400) return failureResult(result, payload, input);
  if (kind === "routing" && typeof data?.title === "string") {
    return {
      title: "Router matched the address",
      detail:
        "PHP called the task handler and returned the task at that address.",
      tone: "success",
      items: [{ label: "Task title", value: data.title }],
    };
  }

  if (kind === "task-delete" && result.status === 204) {
    return {
      title: "Task deleted",
      detail: "PHP removed the task from the database.",
      tone: "success",
    };
  }
  if (
    ["create", "validation", "nested", "task-update"].includes(kind) &&
    data &&
    typeof data.title === "string" &&
    data.id != null
  ) {
    const isCreated = result.status === 201;
    const title =
      kind === "task-update"
        ? "Task updated"
        : isCreated
          ? "Task created"
          : "Task returned";
    let detail = isCreated
      ? "PHP saved the task in SQLite."
      : "PHP saved the changes and returned the updated task.";
    if (kind === "validation" && isCreated)
      detail = "Both fields passed validation, so PHP saved the task.";
    if (kind === "nested" && Array.isArray(data.subtasks)) {
      const count = data.subtasks.length;
      const normalized =
        Array.isArray(sent?.subtasks) &&
        sent.subtasks.some((item) => typeof item === "string");
      detail = `${count} ${count === 1 ? "subtask was" : "subtasks were"} returned as a title and a status.${normalized ? " PHP turned each line into a separate subtask." : ""}`;
    }
    const items = taskItems(data);
    if (kind === "nested" && Array.isArray(data.subtasks)) {
      data.subtasks.forEach((task, index) =>
        items.push({
          label: `Subtask ${index + 1}`,
          value: `${task.title} · ${task.done ? "Done" : "Not done"}`,
        }),
      );
    }
    return { title, detail, tone: "success", items };
  }
  if (kind === "filters" && Array.isArray(data)) {
    const page = payload.meta?.pagination;
    return {
      title: page
        ? `${page.total} ${page.total === 1 ? "matching task" : "matching tasks"}`
        : `${data.length} ${data.length === 1 ? "task" : "tasks"} returned`,
      detail: page?.total
        ? `Showing page ${page.page} of ${page.pages}, with up to ${page.per_page} tasks per page.`
        : "Try changing the title or status filter.",
      tone: "success",
      items: data.map((task) => ({
        label: `Task #${task.id}`,
        value: `${task.title} · ${task.done ? "complete" : "incomplete"}`,
      })),
    };
  }
  if (
    kind === "schema" &&
    data &&
    typeof data === "object" &&
    !Array.isArray(data)
  ) {
    const fields = Object.entries(data).filter(
      ([, field]) => field && typeof field === "object" && "type" in field,
    );
    if (fields.length)
      return {
        title: "PHP returned the rules for each field",
        detail: "These rules tell an app what to send when it creates a task.",
        tone: "success",
        items: fields.map(([name, field]) => ({
          label: name,
          value: `${field.type} · ${field.required ? "required" : "optional"}${field.hasDefault ? ` · default: ${display(field.default)}` : ""}${field.items ? ` · nested fields: ${Object.keys(field.items).join(", ")}` : ""}`,
        })),
      };
  }
  if (kind === "container" && data && typeof data.same_instance === "boolean") {
    return {
      title: data.same_instance
        ? "The container reused the controller"
        : "The container returned separate controllers",
      detail: `Two lookups of the controller returned ${data.same_instance ? "the same" : "different"} PHP ${data.same_instance ? "object" : "objects"}. The result below also identifies the resolved services.`,
      tone: "success",
      items: Object.entries(data).map(([label, value]) => ({
        label,
        value: display(value),
      })),
    };
  }
  if (
    kind === "environment" &&
    data &&
    typeof data === "object" &&
    "APP_DEBUG" in data
  ) {
    return {
      title: "PHP read the demo settings",
      detail:
        "Debug mode is an on/off value. The app can use it directly to decide whether to show debugging details.",
      tone: "success",
      items: Object.entries(data).map(([label, value]) => ({
        label,
        value: `${display(value)} (${typeof value})`,
      })),
    };
  }
  if (kind === "logger" && typeof data?.log === "string") {
    const lines = data.log.trim().split("\n").filter(Boolean);
    return {
      title: lines.length ? "A log record was written" : "The log is empty",
      detail: lines.length
        ? "The latest line below was read from the sandbox’s actual log file. Run again to append another record."
        : "The API returned no log content. Inspect the raw response for details.",
      tone: lines.length ? "success" : "warning",
      items: lines.length
        ? [{ label: "Latest log line", value: lines.at(-1) }]
        : [],
    };
  }
  return {
    title: "Request completed",
    detail: `${input.method} ${input.path} returned HTTP ${result.status}.${result.status === 204 ? " The response has no body." : " Open the technical details to inspect its headers and response body."}`,
    tone: "success",
  };
}
