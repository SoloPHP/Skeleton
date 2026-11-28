const start = {
  id: "application",
  label: "Receive request",
  package: "Application",
  detail:
    "The application receives the action from the page and starts processing it.",
};
const route = {
  id: "router",
  label: "Find the handler",
  package: "Router",
  detail: "The router chooses which PHP function should answer this request.",
};
const container = {
  id: "container",
  label: "Set up the handler",
  package: "Container",
  detail:
    "The container gives the handler the objects it needs to do its work.",
};
const reply = {
  id: "reply",
  label: "Send an answer",
  package: "HTTP Emitter",
  detail:
    "The emitter sends PHP’s answer back so the page can show the result.",
};

function makeFlow(lesson) {
  const role = (name) =>
    lesson.packages.find((item) => item.name === name)?.role;
  const steps = [start, route, container];
  if (["create", "validation", "nested"].includes(lesson.kind)) {
    steps.push(
      {
        id: "input",
        label: "Check the form",
        package: "Input + Validator",
        detail:
          lesson.packages
            .filter(({ name }) => ["Input", "Validator"].includes(name))
            .map(({ role }) => role)
            .join(" ") +
          (lesson.kind === "create"
            ? " Validator checks that the title is present and unused."
            : ""),
      },
      {
        id: "repository",
        label: "Save the task",
        package: "Repository",
        detail:
          "The repository writes the task to SQLite and returns the saved record.",
      },
    );
  } else if (lesson.kind === "filters") {
    steps.push(
      {
        id: "input",
        label: "Read the filters",
        package: "Input + Validator",
        detail: role("Input"),
      },
      {
        id: "repository",
        label: "Find matches",
        package: "Repository",
        detail: role("Repository"),
      },
    );
  } else if (lesson.kind === "routing") {
    steps.push({
      id: "repository",
      label: "Look up the task",
      package: "Repository",
      detail:
        "Once the address matches, PHP asks the repository for the task at that address.",
    });
  } else if (lesson.kind === "schema") {
    steps.push({
      id: "input",
      label: "Describe the fields",
      package: "Input",
      detail: role("Input"),
    });
  } else if (lesson.kind === "environment") {
    steps.unshift({
      id: "environment",
      label: "Read settings",
      package: "Dotenv",
      detail: role("Dotenv"),
    });
  } else if (lesson.kind === "logger") {
    steps.push({
      id: "logger",
      label: "Record the event",
      package: "Logger",
      detail: role("Logger"),
    });
  }
  return [...steps, reply];
}

const focusStep = {
  create: "repository",
  validation: "input",
  nested: "input",
  filters: "repository",
  schema: "input",
  routing: "router",
  container: "container",
  environment: "environment",
  logger: "logger",
};

function explainOutcome(lesson, input, response, summary) {
  if (
    response.status === 422 &&
    ["create", "validation", "nested", "filters"].includes(lesson.kind)
  ) {
    return {
      id: "input",
      blocked: true,
      detail: summary.detail,
      items: summary.items,
    };
  }
  if (lesson.kind === "routing" && response.status === 404) {
    const rejected = input.path === "/tasks/007";
    return {
      id: rejected ? "router" : "repository",
      blocked: true,
      detail: rejected
        ? "The address has a leading zero, so it doesn’t match a task route. PHP replies with 404 before looking up a task."
        : "The address matched the route. The repository could not find that task.",
    };
  }
  if (response.status >= 400)
    return { id: "reply", detail: summary.detail, unknown: true };
  const id = focusStep[lesson.kind];
  if (lesson.kind === "create" && response.status === 201) {
    const data = JSON.parse(response.body).data;
    return {
      id,
      detail: "Only the title came from the form. Here’s what PHP saved.",
      items: [
        { label: "From the form", value: JSON.parse(input.body).title },
        {
          label: "Saved in SQLite",
          value: `Task #${data.id} · ${data.done ? "Done" : "Not done"}`,
        },
      ],
    };
  }
  if (lesson.kind === "nested" && response.status === 201) {
    return {
      id,
      detail:
        "Each line went in as text. PHP gave each subtask its own status.",
      items: (summary.items ?? []).filter(({ label }) =>
        label.startsWith("Subtask"),
      ),
    };
  }
  if (lesson.kind === "filters") {
    return {
      id,
      detail: summary.title + ". " + summary.detail,
      items: summary.items,
    };
  }
  if (lesson.kind === "routing") {
    return { id, detail: summary.detail, items: summary.items };
  }
  return { id, detail: summary.detail };
}

export function createRequestFlow(root) {
  const track = root.querySelector("ol");
  const message = root.querySelector("[data-flow-message]");
  const explanation = root.querySelector("[data-flow-detail]");
  const title = explanation.querySelector("h4");
  const detail = explanation.querySelector("p");
  const evidence = explanation.querySelector("dl");
  let lesson;
  let outcome;
  let steps = [];

  function select(step) {
    for (const button of track.querySelectorAll("button")) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.step === step.id),
      );
    }
    const observation = outcome?.id === step.id ? outcome : undefined;
    const skipped =
      track.querySelector(`[data-step="${step.id}"]`).dataset.state ===
      "skipped";
    title.textContent = step.label;
    detail.textContent =
      observation?.detail ??
      (skipped
        ? "This step was skipped because processing stopped earlier."
        : step.detail);
    evidence.replaceChildren();
    for (const item of observation?.items ?? []) {
      const term = document.createElement("dt");
      const value = document.createElement("dd");
      term.textContent = item.label;
      value.textContent = item.value;
      evidence.append(term, value);
    }
    evidence.hidden = !evidence.children.length;
  }

  function setOutcome(next, statusText) {
    outcome = next;
    message.textContent = statusText;
    const stop = next?.blocked
      ? steps.findIndex(({ id }) => id === next.id)
      : -1;
    for (const [index, button] of Array.from(
      track.querySelectorAll("button"),
    ).entries()) {
      let state = "";
      if (index === stop) state = "blocked";
      else if (stop >= 0 && index > stop && button.dataset.step !== "reply")
        state = "skipped";
      else if (next && (!next.unknown || button.dataset.step === "reply"))
        state = "reached";
      button.dataset.state = state;
      button.querySelector("small").textContent =
        { blocked: "Stopped here", skipped: "Skipped" }[state] ?? "";
    }
    select(
      steps.find(({ id }) => id === (next?.id ?? focusStep[lesson.kind])) ??
        steps[0],
    );
  }

  return {
    show(next) {
      lesson = next;
      steps = makeFlow(lesson);
      track.style.setProperty("--step-count", steps.length);
      track.replaceChildren(
        ...steps.map((step) => {
          const position = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.step = step.id;
          button.setAttribute("aria-controls", "flow-detail");
          const action = document.createElement("span");
          action.textContent = step.label;
          const name = document.createElement("span");
          name.textContent = step.package;
          name.className = "flow-package";
          button.append(action, name, document.createElement("small"));
          button.addEventListener("click", () => select(step));
          position.append(button);
          return position;
        }),
      );
      setOutcome(
        undefined,
        "Try the example or select a step to see what each package does.",
      );
    },
    finish(input, response, summary) {
      const next = explainOutcome(lesson, input, response, summary);
      setOutcome(
        next,
        next.blocked
          ? "Processing stopped early. PHP still sent an answer."
          : summary.title + ".",
      );
    },
  };
}
