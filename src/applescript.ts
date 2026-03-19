import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export async function runAppleScript(script: string): Promise<string> {
  const { stdout } = await execFileAsync("osascript", ["-e", script], {
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout.trim();
}

export async function runJXA(script: string): Promise<string> {
  const { stdout } = await execFileAsync(
    "osascript",
    ["-l", "JavaScript", "-e", script],
    { maxBuffer: 10 * 1024 * 1024 }
  );
  return stdout.trim();
}
