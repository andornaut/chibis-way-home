import { spawnSync } from "node:child_process";

// The pinned lint tools run through the package.json scripts that own their pins, so the
// container and a native run check one version from the lockfile.
function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error || result.status !== 0) {
    const failure = `${command} ${args.join(" ")} failed: ${result.signal ?? result.status}`;
    console.error(result.error?.message ?? failure);
    process.exit(result.status || 1);
  }
}

for (const script of ["lint:node", "lint:markdown"]) {
  run("npm", ["run", script]);
}
