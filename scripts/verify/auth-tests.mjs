// verify subcommand (Builder A): plan CHECK for test/auth.test.mjs, at least 7 tests.
import { runSuite } from "./_suite.mjs";
export default async function run() { return runSuite("auth-tests", "test/auth.test.mjs", 7); }
