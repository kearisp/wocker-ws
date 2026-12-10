import OS from "os";
import Path from "path";


export {WOCKER_VERSION} from "@wocker/core";
export const WOCKER_DATA_DIR: string = process.env.WS_DIR || Path.join(OS.homedir(), ".workspace");
export const ROOT_DIR = Path.join(__dirname, "..");
export const PRESETS_DIR = Path.join(ROOT_DIR, "presets");
export const PLUGINS_DIR = Path.join(ROOT_DIR, "plugins");
export const VIRTUAL_HOST_KEY = "VIRTUAL_HOST";
export const KEYTAR_SERVICE: string = process.env.WOCKER_KEYTAR_SERVICE || "wocker";
export const SLOW_PLUGIN_IMPORT_MS = 60;
export const PLUGIN_VERSION_RANGE = "0.x.x || 1.x.x";
export const CA_DIR = "certs/ca";
export const CA_CERT_FILE = "Wocker-CA.crt";
export const CA_KEY_FILE = "Wocker-CA.key";
