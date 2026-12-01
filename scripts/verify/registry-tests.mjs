// verify subcommand (Builder A): plan CHECK for test/registry.test.mjs, at least 10 tests.
import { runSuite } from "./_node-test.mjs";
export default async function run() { return runSuite("registry-tests", "test/registry.test.mjs", 10); }
