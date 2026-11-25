import { useCallback } from 'react';
import { wsClient } from '../ws/client';
import { useGameStore } from '../store/useGameStore';
import { RoomSettings } from '../store/types';

export function useRoom() {
  const setError = useGameStore((s) => s.setError);
  const setSession = useGameStore((s) => s.setSession);

  const createRoom = useCallback(
    (displayName: string, settings?: Partial<RoomSettings>, initialStack = 2000) => {
      setError(null);
      wsClient.send('room:create', {
        display_name: displayName,
        settings,
        initial_stack: initialStack,
      });
    },
    [setError]
  );

  const joinRoom = useCallback(
    (roomCode: string, displayName: string) => {
      setError(null);
      setSession({
        roomCode: roomCode.trim().toUpperCase(),
        playerId: '',
        sessionToken: '',
        displayName: displayName.trim(),
      });
      wsClient.send('room:join', {
        room_code: roomCode.trim().toUpperCase(),
        display_name: displayName.trim(),
      });
    },
    [setError, setSession]
  );

  return { createRoom, joinRoom };
}

