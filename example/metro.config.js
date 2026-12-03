// The library lives one folder up (linked via "file:.."). Watch it, and resolve
// its imports (e.g. expo-modules-core) from this example's node_modules.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const libraryRoot = path.resolve(__dirname, "..");

config.watchFolders = [libraryRoot];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];
// The "file:.." link points back at the repo root, which contains this example
// again — exclude that loop so Metro doesn't serve stale copies of App.tsx.
const escape = (p) => p.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const loopedExample = path.resolve(__dirname, "node_modules", "expo-native-address-autocomplete", "example");
config.resolver.blockList = [new RegExp(`^${escape(loopedExample)}/.*`)];

module.exports = config;
