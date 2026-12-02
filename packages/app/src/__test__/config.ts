import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const created: string[] = [];

/** A new empty temporary directory, removed by `cleanUp`. */
export function tempDirectory(): string {
    const directory = mkdtempSync(join(tmpdir(), "tac-tics-types-"));
    created.push(directory);
    return directory;
}

/** Removes every temporary directory made since the last call. */
export function cleanUp(): void {
    for (const directory of created.splice(0)) rmSync(directory, { recursive: true, force: true });
};
