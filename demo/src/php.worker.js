import { PHP, loadPHPRuntime } from "@php-wasm/universal";
import { getPHPLoaderModule } from "@php-wasm/web-8-4";
import { mountApplication, request, seed } from "./engine.js";

let startup;
let queue = Promise.resolve();

async function startPhp(bundleUrl) {
  const [runtime, response] = await Promise.all([
    getPHPLoaderModule().then((module) => loadPHPRuntime(module)),
    fetch(bundleUrl),
  ]);
  if (!response.ok)
    throw new Error(`Application download failed (${response.status})`);
  const php = new PHP(runtime);
  mountApplication(php, await response.json());
  return { php, initial: await seed(php) };
}

self.addEventListener("message", ({ data }) => {
  if (!data || (data.type !== "init" && data.type !== "request")) return;
  const { id, type, payload } = data;
  // Keep the same PHP instance for later messages, including on Safari’s JSPI path.
  if (type === "init") startup ??= startPhp(payload.bundleUrl);
  queue = queue.then(async () => {
    try {
      if (!startup) throw new Error("PHP has not been initialized");
      const { php, initial } = await startup;
      const result = type === "init" ? initial : await request(php, payload);
      self.postMessage({ id, result });
    } catch (error) {
      self.postMessage({ id, error: error.message || String(error) });
    }
  });
});
