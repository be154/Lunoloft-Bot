import fs from "fs/promises";
import path from "path";

function formatTimestamp(date) {
  return date.toISOString();
}

function formatFilename(date) {
  const pad = (num) => String(num).padStart(2, "0");
  return `log-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(
    date.getDate()
  )}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(
    date.getSeconds()
  )}.log`;
}

function normalizeArg(arg) {
  if (arg instanceof Error) {
    return `${arg.name}: ${arg.message}\n${arg.stack ?? ""}`.trim();
  }
  if (typeof arg === "object") {
    try {
      return JSON.stringify(arg);
    } catch {
      return "[object]";
    }
  }
  return String(arg);
}

async function pruneLogs(logDir, keepDays) {
  const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
  try {
    const entries = await fs.readdir(logDir, { withFileTypes: true });
    await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.startsWith("log-"))
        .map(async (entry) => {
          const fullPath = path.join(logDir, entry.name);
          const stat = await fs.stat(fullPath);
          if (stat.mtimeMs < cutoff) {
            await fs.unlink(fullPath);
          }
        })
    );
  } catch (error) {
    // Ignore log cleanup errors.
  }
}

export async function initLogger(rootDir, options = {}) {
  const logDir = path.join(rootDir, "logs");
  const keepDays = options.keepDays ?? 7;
  await fs.mkdir(logDir, { recursive: true });
  await pruneLogs(logDir, keepDays);

  const filename = formatFilename(new Date());
  const filePath = path.join(logDir, filename);

  async function write(level, args) {
    const line = `[${formatTimestamp(new Date())}] [${level}] ${args
      .map(normalizeArg)
      .join(" ")}\n`;
    await fs.appendFile(filePath, line, "utf8");
  }

  return {
    info: async (...args) => write("INFO", args),
    warn: async (...args) => write("WARN", args),
    error: async (...args) => write("ERROR", args),
    filePath,
  };
}

export function registerProcessHandlers(logger) {
  process.on("uncaughtException", (error) => {
    void logger.error("Uncaught exception:", error);
  });
  process.on("unhandledRejection", (reason) => {
    void logger.error("Unhandled rejection:", reason);
  });
  process.on("warning", (warning) => {
    void logger.warn("Process warning:", warning);
  });
}
