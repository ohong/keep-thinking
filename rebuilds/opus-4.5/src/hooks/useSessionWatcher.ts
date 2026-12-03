import { useState, useEffect } from "react";
import { watch } from "fs";
import type { SessionState } from "../types.js";

const IDLE_TIMEOUT_MS = 3000;

interface UseSessionWatcherOptions {
  projectsDir: string;
}

export function useSessionWatcher({ projectsDir }: UseSessionWatcherOptions): SessionState {
  const [state, setState] = useState<SessionState>({
    active: false,
    lastActivity: 0,
  });

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const handleActivity = () => {
      const now = Date.now();

      setState((prev) => ({
        ...prev,
        active: true,
        lastActivity: now,
      }));

      if (timeout) {
        clearTimeout(timeout);
      }

      timeout = setTimeout(() => {
        setState((prev) => ({
          ...prev,
          active: false,
        }));
      }, IDLE_TIMEOUT_MS);
    };

    const watcher = watch(projectsDir, { recursive: true }, (_event, filename) => {
      if (filename?.endsWith(".jsonl")) handleActivity();
    });

    return () => {
      watcher.close();
      if (timeout) {
        clearTimeout(timeout);
      }
    };
  }, [projectsDir]);

  return state;
}
