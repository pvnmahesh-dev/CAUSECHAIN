'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  ReactNode,
} from 'react';
import { io, Socket } from 'socket.io-client';
import { resolveApiUrl } from '@/lib/config/apiUrl';
import { getAccessToken, subscribeToTokenChanges } from '@/lib/auth/tokenManager';
import { useAuth } from '@/lib/auth/authContext';
import {
  RealtimeConnectionState,
  CollaboratorPresence,
  RealtimeBroadcastEvent,
  RealtimeNotification,
  SocketContextValue,
} from './types';

const SocketContext = createContext<SocketContextValue | null>(null);

const API_BASE = resolveApiUrl();
const SOCKET_BASE = process.env.NEXT_PUBLIC_SOCKET_URL || API_BASE;

interface SocketJoinAck {
  success?: boolean;
  collaborators?: CollaboratorPresence[];
  currentSeq?: number;
}

interface SocketSyncAck {
  success?: boolean;
  requiresFullSync?: boolean;
  events?: RealtimeBroadcastEvent[];
  latestSeq?: number;
}

export function SocketProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>('offline');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeCollaborators, setActiveCollaborators] = useState<CollaboratorPresence[]>([]);
  const [notifications, setNotifications] = useState<RealtimeNotification[]>([]);
  const [latestSeq, setLatestSeq] = useState<number>(0);

  const socketRef = useRef<Socket | null>(null);
  const eventListenersRef = useRef<Map<string, Set<(event: RealtimeBroadcastEvent) => void>>>(new Map());
  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const latestSeqRef = useRef<number>(0);
  const activeProjectRef = useRef<string | null>(null);

  // Sync ref with state
  useEffect(() => {
    latestSeqRef.current = latestSeq;
  }, [latestSeq]);

  useEffect(() => {
    activeProjectRef.current = activeProjectId;
  }, [activeProjectId]);

  /**
   * Processes incoming real-time broadcast events with deduplication and notifications.
   */
  const handleIncomingEvent = useCallback((event: RealtimeBroadcastEvent) => {
    if (!event || !event.eventId) return;

    // Deduplication check
    if (seenEventIdsRef.current.has(event.eventId)) {
      return;
    }
    seenEventIdsRef.current.add(event.eventId);

    // Update monotonic sequence
    if (event.seq > latestSeqRef.current) {
      setLatestSeq(event.seq);
    }

    // Format notification text based on event type
    let title = 'Project Update';
    let message = event.eventType;

    switch (event.eventType) {
      case 'decision:created':
        title = 'New Decision Created';
        message = `${event.payload?.code || 'DEC'}: ${event.payload?.title || 'Untitled Decision'}`;
        break;
      case 'decision:updated':
        title = 'Decision Updated';
        message = `${event.payload?.code || 'DEC'}: ${event.payload?.title || 'Details updated'}`;
        break;
      case 'decision:deleted':
        title = 'Decision Deleted';
        message = `Decision ${event.payload?.code || ''} was archived or removed.`;
        break;
      case 'decision:revision_created':
        title = 'New Revision Snapshot';
        message = `Revision ${event.payload?.version || 'v'}: ${event.payload?.changeSummary || ''}`;
        break;
      case 'decision:relationship_created':
        title = 'Causal Link Created';
        message = `New relationship (${event.payload?.type || 'LEADS_TO'}) connected decisions.`;
        break;
      case 'evidence:uploaded':
        title = 'Evidence Artifact Ingested';
        message = `File: ${event.payload?.fileName || 'Artifact'}`;
        break;
      case 'evidence:linked':
        title = 'Evidence Linked';
        message = `Evidence linked to decision.`;
        break;
      case 'scenario:created':
        title = 'What-If Scenario Created';
        message = `Scenario: ${event.payload?.name || 'Counterfactual scenario'}`;
        break;
      case 'ai:started':
        title = 'AI Council Deliberation';
        message = 'Multi-agent deliberation initiated.';
        break;
      case 'ai:consensus_ready':
        title = 'AI Council Consensus Ready';
        message = 'The four-agent council has formulated consensus.';
        break;
      case 'ai:cancelled':
        title = 'AI Council Cancelled';
        message = 'Deliberation was cancelled.';
        break;
    }

    const newNotification: RealtimeNotification = {
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      eventId: event.eventId,
      eventType: event.eventType,
      title,
      message,
      timestamp: event.timestamp || new Date().toISOString(),
      read: false,
      data: event.payload,
    };

    setNotifications((prev) => [newNotification, ...prev.slice(0, 49)]); // Bounded to 50 notifications

    // Trigger registered subscribers
    const listeners = eventListenersRef.current.get(event.eventType);
    if (listeners) {
      listeners.forEach((fn) => fn(event));
    }

    // Trigger universal listeners
    const allListeners = eventListenersRef.current.get('*');
    if (allListeners) {
      allListeners.forEach((fn) => fn(event));
    }
  }, []);

  /**
   * Initializes and maintains the Socket.IO connection.
   */
  useEffect(() => {
    let active = true;

    if (!isAuthenticated) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      queueMicrotask(() => {
        if (!active) return;
        setConnectionState('offline');
        setActiveCollaborators([]);
      });
      return () => {
        active = false;
      };
    }

    const token = getAccessToken();
    if (!token) {
      queueMicrotask(() => {
        if (!active) return;
        setConnectionState('offline');
      });
      return () => {
        active = false;
      };
    }

    // Connect to backend Socket.IO endpoint (direct to Render backend via SOCKET_BASE)
    const socket = io(SOCKET_BASE, {
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      autoConnect: true,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnectionState('connected');

      // Reconnection Catch-up: Rejoin project and request missed events
      if (activeProjectRef.current) {
        const projId = activeProjectRef.current;
        const currentSeq = latestSeqRef.current;

        setConnectionState('synchronizing');

        socket.emit('project:join', { projectId: projId }, (ack: SocketJoinAck) => {
          if (ack && ack.success) {
            if (ack.collaborators) {
              setActiveCollaborators(ack.collaborators);
            }

            // Sync missed events
            socket.emit('events:sync', { projectId: projId, sinceSeq: currentSeq }, (syncAck: SocketSyncAck) => {
              if (syncAck && syncAck.success) {
                if (syncAck.requiresFullSync) {
                  // If gap too large, signal connection is healthy but state should refresh
                  setConnectionState('connected');
                } else if (syncAck.events && Array.isArray(syncAck.events)) {
                  syncAck.events.forEach((evt: RealtimeBroadcastEvent) => {
                    handleIncomingEvent(evt);
                  });
                  if (syncAck.latestSeq) {
                    setLatestSeq(syncAck.latestSeq);
                  }
                  setConnectionState('connected');
                } else {
                  setConnectionState('connected');
                }
              } else {
                setConnectionState('connected');
              }
            });
          } else {
            setConnectionState('connected');
          }
        });
      }
    });

    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') {
        setConnectionState('offline');
      } else {
        setConnectionState('reconnecting');
      }
    });

    socket.on('connect_error', () => {
      setConnectionState('error');
    });

    // Inbound broadcast events
    socket.on('event', (broadcastEvent: RealtimeBroadcastEvent) => {
      handleIncomingEvent(broadcastEvent);
    });

    // Presence events
    socket.on('presence:joined', (payload: { projectId: string; collaborator: CollaboratorPresence }) => {
      if (payload.projectId === activeProjectRef.current) {
        setActiveCollaborators((prev) => {
          const exists = prev.some((c) => c.userId === payload.collaborator.userId);
          if (exists) {
            return prev.map((c) => (c.userId === payload.collaborator.userId ? payload.collaborator : c));
          }
          return [...prev, payload.collaborator];
        });
      }
    });

    socket.on('presence:left', (payload: { projectId: string; userId: string; socketId: string }) => {
      if (payload.projectId === activeProjectRef.current) {
        setActiveCollaborators((prev) => prev.filter((c) => c.userId !== payload.userId));
      }
    });

    socket.on('presence:updated', (payload: { projectId: string; collaborator: CollaboratorPresence }) => {
      if (payload.projectId === activeProjectRef.current) {
        setActiveCollaborators((prev) =>
          prev.map((c) => (c.userId === payload.collaborator.userId ? payload.collaborator : c))
        );
      }
    });

    // Subscribe to token changes (re-authenticate socket when token refreshed)
    const unsubscribeToken = subscribeToTokenChanges((newToken) => {
      if (!newToken) {
        socket.disconnect();
      } else if (socket.connected) {
        socket.auth = { token: newToken };
      }
    });

    return () => {
      active = false;
      unsubscribeToken();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isAuthenticated, handleIncomingEvent]);

  /**
   * Joins a verified project room.
   */
  const joinProject = useCallback(async (projectId: string): Promise<boolean> => {
    setActiveProjectId(projectId);

    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      return false;
    }

    return new Promise<boolean>((resolve) => {
      socket.emit('project:join', { projectId }, (ack: SocketJoinAck) => {
        if (ack && ack.success) {
          if (ack.collaborators) {
            setActiveCollaborators(ack.collaborators);
          }
          if (typeof ack.currentSeq === 'number') {
            setLatestSeq(ack.currentSeq);
          }
          resolve(true);
        } else {
          resolve(false);
        }
      });
    });
  }, []);

  /**
   * Leaves a project room.
   */
  const leaveProject = useCallback((projectId: string) => {
    setActiveProjectId(null);
    setActiveCollaborators([]);

    const socket = socketRef.current;
    if (socket && socket.connected) {
      socket.emit('project:leave', { projectId });
    }
  }, []);

  /**
   * Updates collaborator activity label.
   */
  const setActivity = useCallback((activity: string) => {
    const socket = socketRef.current;
    const projId = activeProjectRef.current;
    if (socket && socket.connected && projId) {
      socket.emit('presence:activity', { projectId: projId, activity });
    }
  }, []);

  /**
   * Subscribes to specific real-time event types.
   */
  const onEvent = useCallback((eventType: string, handler: (event: RealtimeBroadcastEvent) => void) => {
    if (!eventListenersRef.current.has(eventType)) {
      eventListenersRef.current.set(eventType, new Set());
    }
    eventListenersRef.current.get(eventType)!.add(handler);

    return () => {
      const set = eventListenersRef.current.get(eventType);
      if (set) {
        set.delete(handler);
        if (set.size === 0) {
          eventListenersRef.current.delete(eventType);
        }
      }
    };
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const unreadNotificationCount = notifications.filter((n) => !n.read).length;

  const value: SocketContextValue = {
    connectionState,
    activeProjectId,
    activeCollaborators,
    notifications,
    unreadNotificationCount,
    latestSeq,
    joinProject,
    leaveProject,
    setActivity,
    markNotificationRead,
    clearAllNotifications,
    onEvent,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket(): SocketContextValue {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}
