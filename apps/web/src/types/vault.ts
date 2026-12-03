export type ThemeMode = "light" | "warm-light" | "dark" | "comfort-dark";

export type FontPreset = "humanist" | "editorial" | "geometric" | "mono";

export type WorkspaceMode = "page" | "canvas" | "collections" | "graph";

export type NoteStatus = "backlog" | "in-progress" | "done";

export interface VaultNote {
  id: string;
  folder: string;
  title: string;
  status: NoteStatus;
  tags: string[];
  body: string;
  updatedAt: number;
  createdAt: number;
  favorite?: boolean;
  icon?: string;
  trashedAt?: number | null;
  properties?: Record<string, string>;
}

export interface NoteCheckpoint {
  id: string;
  noteId: string;
  label: string;
  title: string;
  body: string;
  createdAt: number;
}

export type CanvasNodeType = "note" | "sticky" | "shape" | "text" | "frame" | "stroke";
export type ShapeKind = "rect" | "roundedRect" | "ellipse" | "diamond" | "triangle";
export type RenderStyle = "general" | "scribbled";
export type StrokeStyle = "solid" | "dashed" | "none";
export type ConnectorRouting = "curve" | "elbowed" | "straight";
export type ConnectorMarker = "none" | "arrow" | "triangle" | "circle" | "diamond";
export type AnchorPort = "auto" | "top" | "right" | "bottom" | "left";

export interface CanvasNode {
  id: string;
  type: CanvasNodeType;
  noteId?: string;
  title?: string;
  text?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  shapeKind?: ShapeKind;
  renderStyle?: RenderStyle;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  strokeStyle?: StrokeStyle;
  textColor?: string;
  fontSize?: number;
  textAlign?: "left" | "center" | "right";
  rotation?: number;
  locked?: boolean;
  groupId?: string;
  zIndex?: number;
  strokeKind?: "pen" | "highlighter";
  /** Points relative to (x, y): [dx, dy, pressure?] */
  points?: Array<[number, number, number?]>;
  collapsed?: boolean;
  presentationOrder?: number;
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  routing?: ConnectorRouting;
  startMarker?: ConnectorMarker;
  endMarker?: ConnectorMarker;
  strokeColor?: string;
  strokeWidth?: number;
  strokeStyle?: "solid" | "dashed";
  renderStyle?: RenderStyle;
  fromPort?: AnchorPort;
  toPort?: AnchorPort;
}

export interface CanvasBoard {
  id: string;
  name: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  updatedAt: number;
}

export interface SavedCollection {
  id: string;
  name: string;
  filterStatus?: NoteStatus | "all";
  filterTag?: string;
  filterFolder?: string;
  onlyFavorites?: boolean;
  viewMode: "table" | "kanban";
}

export interface TypographySettings {
  fontPreset: FontPreset;
  fontSize: number;
  lineHeight: number;
  measure: "62ch" | "70ch" | "100%";
}

export interface SyncState {
  offline: boolean;
  status: "local" | "synced" | "syncing" | "offline" | "error";
  pendingDeltas: number;
  lastSyncedAt: number | null;
  googleConnected: boolean;
  passphraseConfigured: boolean;
  lastError?: string;
}
