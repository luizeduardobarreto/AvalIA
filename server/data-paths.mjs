import path from "node:path";
import { fileURLToPath } from "node:url";

const defaultRoot = fileURLToPath(new URL("../data/", import.meta.url));
export function dataPath(...parts) {
  return path.resolve(process.env.AVALIA_DATA_DIR || defaultRoot, ...parts);
}
