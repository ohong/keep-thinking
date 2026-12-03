import React from "react";
import { Box, Text } from "ink";

interface IdleScreenProps {
  lastScore: number;
  lastTotal: number;
}

export function IdleScreen({ lastScore, lastTotal }: IdleScreenProps) {
  return (
    <Box flexDirection="column" alignItems="center" justifyContent="center" padding={2}>
      <Text color="green" bold>
        Get busy coding
      </Text>
      <Box marginTop={1}>
        <Text dimColor>Waiting for Claude Code session activity...</Text>
      </Box>
      {lastTotal > 0 && (
        <Box marginTop={1}>
          <Text color="cyan">Last session: {lastScore}/{lastTotal} correct</Text>
        </Box>
      )}
      <Box marginTop={2}>
        <Text dimColor>Press q to quit</Text>
      </Box>
    </Box>
  );
}
