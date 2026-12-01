
import * as  ts from "typescript";


const createWorkerSource = () => `
self.onmessage = async (event) => {
  const { code } = event.data;

  const formatValue = (value) => {
    if (typeof value === "string") return value;

    if (value instanceof Error) {
      return value.stack || value.message;
    }

    try {
      const formatted = JSON.stringify(value, null, 2);
      return formatted === undefined ? String(value) : formatted;
    } catch {
      return String(value);
    }
  };

  const sendOutput = (level, values) => {
    self.postMessage({
      type: "output",
      level,
      text: values.map(formatValue).join(" "),
    });
  };

  const runnerConsole = {
    log: (...args) => sendOutput("log", args),
    info: (...args) => sendOutput("info", args),
    warn: (...args) => sendOutput("warn", args),
    error: (...args) => sendOutput("error", args),
    debug: (...args) => sendOutput("log", args),
    table: (value) => sendOutput("log", [value]),
    clear: () => self.postMessage({ type: "clear" }),
  };

  try {
    const blocked = () => {
      throw new Error("Network access is disabled in this runner.");
    };

    for (const api of [
      "fetch",
      "XMLHttpRequest",
      "WebSocket",
      "EventSource",
      "importScripts",
    ]) {
      try {
        Object.defineProperty(self, api, {
          value: blocked,
          writable: false,
          configurable: false,
        });
      } catch {
        // Continue if overriding is not supported.
      }
    }

    self.console = runnerConsole;

    const AsyncFunction =
      Object.getPrototypeOf(async function () {}).constructor;

    const execute = new AsyncFunction(
      "console",
      '"use strict";\\n' + code
    );

    const result = await execute(runnerConsole);

    if (result !== undefined) {
      sendOutput("result", [result]);
    }

    self.postMessage({ type: "done" });
  } catch (error) {
    sendOutput("error", [
      error?.stack || error?.message || String(error),
    ]);

    self.postMessage({ type: "done" });
  }
};
`;

export const runJavaScript = (
  code,
  { onOutput, onClear, onComplete, onError } = {},
  timeoutMs = 10000
) => {
  const blob = new Blob([createWorkerSource()], {
    type: "text/javascript",
  });

  const workerUrl = URL.createObjectURL(blob);
  const worker = new Worker(workerUrl);

  let finished = false;

  const cleanup = () => {
    if (finished) return;

    finished = true;
    window.clearTimeout(timeoutId);
    worker.terminate();
    URL.revokeObjectURL(workerUrl);
    onComplete?.();
  };

  const timeoutId = window.setTimeout(() => {
    onOutput?.({
      level: "error",
      text: `Execution stopped: the ${timeoutMs / 1000}-second time limit was reached.`,
    });

    cleanup();
  }, timeoutMs);

  worker.onmessage = (event) => {
    const message = event.data;

    if (message.type === "output") {
      onOutput?.({
        level: message.level,
        text: message.text,
      });
    }

    if (message.type === "clear") {
      onClear?.();
    }

    if (message.type === "done") {
      cleanup();
    }
  };

  worker.onerror = (event) => {
    onError?.(event.message || "An unexpected worker error occurred.");
    cleanup();
  };

  worker.postMessage({ code });

  return () => {
    cleanup();
  };
};

// ------------------------------------------
// TYPESCRIPT COMPILATION AND EXECUTION
// ------------------------------------------

export const runTypeScript = (
  code,
  callbacks = {},
  timeoutMs = 10000
) => {
  const {
    onOutput,
    onClear,
    onComplete,
    onError,
  } = callbacks;

  try {
    const result = ts.transpileModule(code, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        strict: true,
        removeComments: false,
      },
      fileName: "main.ts",
      reportDiagnostics: true,
    });

    const errors = (result.diagnostics || []).filter(
      (diagnostic) =>
        diagnostic.category === ts.DiagnosticCategory.Error
    );

    if (errors.length > 0) {
      const formattedErrors = errors.map((diagnostic) => {
        const message = ts.flattenDiagnosticMessageText(
          diagnostic.messageText,
          "\n"
        );

        if (!diagnostic.file || diagnostic.start === undefined) {
          return message;
        }

        const position = diagnostic.file.getLineAndCharacterOfPosition(
          diagnostic.start
        );

        return `Line ${position.line + 1}, Column ${position.character + 1}: ${message}`;
      });

      onOutput?.({
        level: "error",
        text: `TypeScript compilation failed:\n\n${formattedErrors.join("\n")}`,
      });

      onComplete?.();

      return () => { };
    }

    onOutput?.({
      level: "info",
      text: "TypeScript compiled successfully. Starting execution...",
    });

    return runJavaScript(
      result.outputText,
      {
        onOutput,
        onClear,
        onComplete,
        onError,
      },
      timeoutMs
    );
  } catch (error) {
    onOutput?.({
      level: "error",
      text: error?.message || "TypeScript compilation failed.",
    });

    onComplete?.();

    return () => { };
  }
};
