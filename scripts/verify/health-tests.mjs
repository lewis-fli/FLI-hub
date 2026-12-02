// verify subcommand (Builder A): plan CHECK for test/health.test.mjs, at least 10 tests.
import { runSuite } from "./_suite.mjs";
export default async function run() { return runSuite("health-tests", "test/health.test.mjs", 10); }
