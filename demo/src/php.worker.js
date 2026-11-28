import { PHP, loadPHPRuntime } from "@php-wasm/universal";
import { getPHPLoaderModule } from "@php-wasm/web-8-4";
import { mountApplication, request, seed } from "./engine.js";

let php;
let queue = Promise.resolve();
self.onmessage = ({ data: { id, type, payload } }) => {
  queue = queue.then(async () => {
    try {
      let result;
      if (type === "init") {
        const [runtime, response] = await Promise.all([
          getPHPLoaderModule().then((module) => loadPHPRuntime(module)),
          fetch(payload.bundleUrl),
        ]);
        if (!response.ok)
          throw new Error(`Application download failed (${response.status})`);
        php = new PHP(runtime);
        mountApplication(php, await response.json());
        result = await seed(php);
      } else {
        if (!php) throw new Error("PHP is not ready");
        result = await request(php, payload);
      }
      self.postMessage({ id, result });
    } catch (error) {
      self.postMessage({ id, error: error.message || String(error) });
    }
  });
};
