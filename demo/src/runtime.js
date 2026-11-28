export function createRuntime() {
  let worker;
  let nextId = 0;
  const pending = new Map();
  function dispose(reason = "Runtime stopped") {
    worker?.terminate();
    worker = undefined;
    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer);
      reject(new Error(reason));
    }
    pending.clear();
  }
  function send(type, payload) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(
        () => dispose("PHP took too long. Reset the playground to try again."),
        type === "init" ? 120000 : 30000,
      );
      pending.set(id, { resolve, reject, timer });
      worker.postMessage({ id, type, payload });
    });
  }
  async function init() {
    dispose();
    worker = new Worker(new URL("./php.worker.js", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }) => {
      const call = pending.get(data.id);
      if (!call) return;
      clearTimeout(call.timer);
      pending.delete(data.id);
      data.error
        ? call.reject(new Error(data.error))
        : call.resolve(data.result);
    };
    worker.onerror = (event) =>
      dispose(
        event.message || "Could not load PHP. Check your connection and retry.",
      );
    worker.onmessageerror = () =>
      dispose(
        "Could not read the PHP response. Reset the playground to try again.",
      );
    const bundleUrl = new URL(
      `${import.meta.env.BASE_URL}app-files.json`,
      document.baseURI,
    ).href;
    return send("init", { bundleUrl });
  }
  return {
    init,
    reset: init,
    request: (payload) =>
      worker
        ? send("request", payload)
        : Promise.reject(new Error("Reset the playground to start PHP.")),
    dispose,
  };
}
