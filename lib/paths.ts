import path from "path";

export const rootDir = process.cwd();
export const dataDir = path.join(rootDir, "data");
export const projectsDir = path.join(dataDir, "projects");
export const configDir = path.join(dataDir, "config");
export const settingsPath = path.join(configDir, "model-settings.json");
