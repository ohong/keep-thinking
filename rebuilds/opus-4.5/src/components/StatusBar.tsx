import React from "react";
import { Box, Text } from "ink";

interface StatusBarProps {
  active: boolean;
  elapsedTime: number;
  score: number;
  totalAnswered: number;
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

export function StatusBar({ active, elapsedTime, score, totalAnswered }: StatusBarProps) {
  const statusText = active ? "Time to be usefully distracted" : "Get busy coding";
  const statusColor = active ? "yellow" : "green";

  return (
    <Box flexDirection="row" justifyContent="space-between" marginBottom={1}>
      <Text color={statusColor} bold>
        {statusText}
      </Text>
      <Box>
        {active && totalAnswered > 0 && (
          <Text color="cyan">
            Score: {score}/{totalAnswered} | Time: {formatTime(elapsedTime)}
          </Text>
        )}
      </Box>
    </Box>
  );
}
