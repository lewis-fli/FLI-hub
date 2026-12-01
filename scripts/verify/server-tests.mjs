// verify subcommand (Builder A): plan CHECK for test/server.test.mjs, at least 3 tests.
import { runSuite } from "./_node-test.mjs";
export default async function run() { return runSuite("server-tests", "test/server.test.mjs", 3); }
