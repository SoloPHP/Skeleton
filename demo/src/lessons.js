export const lessons = [
  {
    id: "create",
    kind: "create",
    title: "Create a task",
    shortTitle: "Create a task",
    description:
      "See how a title becomes a saved task with an ID and a status.",
    instruction:
      "Use the suggested title or type your own, then create the task.",
    button: "Create task",
    expected:
      "Look here for the saved task. It will also appear in the task list below.",
    packages: [
      {
        name: "Input",
        role: "Reads the title, calls the app’s ID generator, and starts the task as Not done.",
      },
      {
        name: "Repository",
        role: "Saves the task in SQLite and returns the stored record.",
      },
    ],
    method: "POST",
    path: "/tasks",
    body: { title: "Plan the next release" },
    source: "src/Modules/Task/Inputs/TaskStoreInput.php",
  },
  {
    id: "validation",
    kind: "validation",
    title: "Try saving a task with missing details",
    shortTitle: "Check invalid input",
    description:
      "A task needs a title. If you enter a status, it must be Done or Not done.",
    instruction:
      "Leave the title blank and the status set to Maybe, then try to save.",
    button: "Try to save",
    expected:
      "Look for a message for each invalid field in the result. Then correct the values and try again.",
    packages: [
      {
        name: "Validator",
        role: "Checks that the title is present and that the status is either Done or Not done.",
      },
      {
        name: "Input",
        role: "Applies those rules when it reads the form data, before the task is saved.",
      },
    ],
    method: "POST",
    path: "/tasks",
    body: { title: "", done: "perhaps" },
    source: "src/Modules/Task/Inputs/TaskStoreInput.php",
  },
  {
    id: "nested",
    kind: "nested",
    title: "Create a task with subtasks",
    shortTitle: "Add subtasks",
    description:
      "Turn each line of text into a subtask with its own title and status.",
    instruction: "Enter a task title and put each subtask on a separate line.",
    button: "Save with subtasks",
    expected: "Look for one subtask per line. Each starts as Not done.",
    packages: [
      {
        name: "Input",
        role: "Runs the app’s converter to make a subtask from each line, then supplies the default status.",
      },
      {
        name: "Validator",
        role: "Checks the parent task and the fields of each subtask.",
      },
    ],
    method: "POST",
    path: "/tasks",
    body: {
      title: "Publish the guide",
      subtasks: ["Draft the examples", "Review the screenshots"],
    },
    source: "src/Modules/Task/Inputs/TaskStoreInput.php",
  },
  {
    id: "filters",
    kind: "filters",
    title: "Find matching tasks",
    shortTitle: "Filter the list",
    description: "Search by part of a title, by task status, or by both.",
    instruction:
      "Try the suggested filters first. Clear the word or switch the status to see a different result.",
    button: "Find tasks",
    expected:
      "The result shows how many tasks match and the first two matches by title.",
    packages: [
      {
        name: "Input",
        role: "Reads the search text and turns the status choice into a value PHP can use.",
      },
      {
        name: "Repository",
        role: "Asks SQLite for the matching rows and returns them in pages.",
      },
    ],
    method: "GET",
    path: "/tasks?q=input&done=false&sort=title&per_page=2",
    source: "src/Modules/Task/Inputs/TaskIndexInput.php",
  },
  {
    id: "schema",
    kind: "schema",
    title: "See what the task form accepts",
    shortTitle: "Read the form rules",
    description:
      "An app can ask PHP which fields are required and which have default values.",
    instruction: "Load the rules for creating a task.",
    button: "Show form rules",
    expected:
      "Look for the required title and the default status and subtasks.",
    packages: [
      {
        name: "Input",
        role: "Generates the field descriptions from the same PHP definitions that process task data.",
      },
    ],
    method: "GET",
    path: "/tasks/schema",
    source: "src/Modules/Task/Inputs/TaskStoreInput.php",
  },
  {
    id: "routing",
    kind: "routing",
    title: "See how PHP chooses what to run",
    shortTitle: "Try a task address",
    description: "A route connects a URL to the PHP code that answers it.",
    instruction:
      "Try the address with leading zeros, then switch to the sample task’s address and compare.",
    button: "Open task address",
    expected:
      "The first address is rejected. A valid address lets PHP look up the task.",
    packages: [
      {
        name: "Router",
        role: "Matches task addresses and accepts IDs without leading zeros.",
      },
      {
        name: "Application",
        role: "Runs the selected handler or turns a routing error into a response.",
      },
    ],
    method: "GET",
    path: "/tasks/007",
    source: "src/Modules/Task/TaskRoutes.php",
  },
  {
    id: "container",
    kind: "container",
    title: "See how PHP builds the task handler",
    shortTitle: "Assemble the task handler",
    description:
      "The task handler needs other PHP objects to work. The container supplies them.",
    instruction: "Ask for the task handler twice within one request.",
    button: "Check the task handler",
    expected: "Look for whether both lookups returned the same object.",
    packages: [
      {
        name: "Container",
        role: "Builds the handler with the objects its constructor asks for and reuses it within the request.",
      },
    ],
    method: "GET",
    path: "/__demo/container",
    source: "demo/php/Inspector.php",
  },
  {
    id: "environment",
    kind: "environment",
    title: "Read the demo settings",
    shortTitle: "Read app settings",
    description:
      "Settings control things like the app name and whether debugging is enabled.",
    instruction: "Load the settings from the demo’s configuration file.",
    button: "Show settings",
    expected: "Look for the app name and the on/off value for debug mode.",
    packages: [
      {
        name: "Dotenv",
        role: "Reads the configuration file and returns values as text or booleans, as requested by the app.",
      },
    ],
    method: "GET",
    path: "/__demo/environment",
    source: "demo/php/Inspector.php",
  },
  {
    id: "logger",
    kind: "logger",
    title: "Record what happened",
    shortTitle: "Write a log entry",
    description: "A log keeps a record of what the app did and when.",
    instruction: "Write a sample event and look at the latest entry from PHP.",
    button: "Write log entry",
    expected:
      "Look for a timestamp, the INFO level, and the message Hello from Solo Logger.",
    packages: [
      {
        name: "Logger",
        role: "Writes the event time, level, message, and extra context to the demo’s log file.",
      },
    ],
    method: "POST",
    path: "/__demo/log",
    source: "demo/php/Inspector.php",
  },
];
