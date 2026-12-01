export type RealtimeConnectionState =
  | 'connected'
  | 'reconnecting'
  | 'offline'
  | 'synchronizing'
  | 'error';

export interface CollaboratorPresence {
  socketId: string;
  userId: string;
  name: string;
  email: string;
  roleTitle: string;
  currentActivity?: string;
  joinedAt: number;
  lastActiveAt: number;
}

export type RealtimePayloadValue = string | number | boolean | null | undefined | Record<string, unknown> | unknown[];

export interface RealtimeEventPayload {
  code?: string;
  title?: string;
  version?: string | number;
  changeSummary?: string;
  type?: string;
  fileName?: string;
  name?: string;
  [key: string]: unknown;
}

export interface RealtimeBroadcastEvent<T = RealtimeEventPayload> {
  eventId: string;
  projectId: string;
  seq: number;
  eventType: string;
  payload: T;
  timestamp: string;
}

export interface RealtimeNotification {
  id: string;
  eventId: string;
  eventType: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  data?: RealtimeEventPayload;
}

export interface SocketContextValue {
  connectionState: RealtimeConnectionState;
  activeProjectId: string | null;
  activeCollaborators: CollaboratorPresence[];
  notifications: RealtimeNotification[];
  unreadNotificationCount: number;
  latestSeq: number;
  joinProject: (projectId: string) => Promise<boolean>;
  leaveProject: (projectId: string) => void;
  setActivity: (activity: string) => void;
  markNotificationRead: (id: string) => void;
  clearAllNotifications: () => void;
  onEvent: (eventType: string, handler: (event: RealtimeBroadcastEvent) => void) => () => void;
}
