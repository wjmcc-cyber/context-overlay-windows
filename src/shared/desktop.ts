import type { WorkspaceEdit, WorkspaceState } from './workspaces'
import type { ImportBatchResult, ImportPreview } from './imports'
import type { ContextCopyResult, ContextPreview } from './context'
import type { HighlightState } from './selection'
import type { AllowedApp, WindowsAssistPreferences, WindowsAssistState } from './windows-assist'

export interface DesktopInfo {
  readonly appName: 'Context Overlay'
  readonly integration: 'ChatGPT'
  copyTranscript(text: string): Promise<void>
  speechAvailable(): Promise<boolean>
  armAudio(consent: boolean): Promise<void>
  cancelAudio(): Promise<void>
  transcribeAudio(pcm: Uint8Array): Promise<string>
  onAudioStop(callback: () => void): () => void
  getWindowState(): Promise<DesktopWindowState>
  setAlwaysOnTop(value: boolean): Promise<DesktopWindowState>
  setChatZoom(percent: number): Promise<void>
  setOpacity(value: number): Promise<DesktopWindowState>
  setCaptureProtection(value: boolean): Promise<DesktopWindowState>
  setHighlightAssist(value: boolean): Promise<void>
  copyWindowPreview(data: string): Promise<void>
  previewWindow(path: string): Promise<string>
  cancelWindowPreview(): Promise<void>
  listWindowsApps(): Promise<AllowedApp[]>
  allowWindowsAppFile(): Promise<boolean>
  setWindowsAssist(value: WindowsAssistPreferences): Promise<void>
  setShortcut(value: string): Promise<DesktopWindowState>
  hideWindow(): Promise<void>
  setSettingsOpen(open: boolean): Promise<void>
  minimizeWindow(): Promise<void>
  toggleMaximizeWindow(): Promise<void>
  closeWindow(): Promise<void>
  quit(): Promise<void>
  saveSession(id: string, draft: import('./sessions').SessionDraft): Promise<WorkspaceState>
  deleteSession(id: string, key: string): Promise<WorkspaceState>
  getWorkspaces(): Promise<WorkspaceState>
  createWorkspace(name: string): Promise<WorkspaceState>
  selectWorkspace(id: string): Promise<WorkspaceState>
  updateWorkspace(id: string, edit: WorkspaceEdit): Promise<WorkspaceState>
  deleteWorkspace(id: string, confirmedName: string): Promise<WorkspaceState>
  saveWorkspaces(): Promise<WorkspaceState>
  newWorkspaceChat(id: string, revision: number): Promise<{ preview: ContextPreview | null; message: string }>
  previewContext(id: string): Promise<ContextPreview>
  copyContext(token: string): Promise<ContextCopyResult>
  discardContext(token: string): Promise<void>
  pickWorkspaceFiles(id: string): Promise<ImportBatchResult>
  importDroppedFiles(id: string, files: File[]): Promise<ImportBatchResult>
  removeWorkspaceFile(id: string, fileId: string): Promise<WorkspaceState>
  selectWorkspaceFile(id: string, fileId: string, selected: boolean): Promise<WorkspaceState>
  previewWorkspaceFile(id: string, fileId: string): Promise<ImportPreview>
  showWorkspaceFile(id: string, fileId: string): Promise<void>
  onWorkspacesChanged(listener: (state: WorkspaceState) => void): () => void
  onWindowStateChanged(listener: (state: DesktopWindowState) => void): () => void
  getProviderState(): Promise<ProviderState>
  retryChatGPT(): Promise<void>
  goBackInChatGPT(): Promise<void>
  openChatGPTInBrowser(): Promise<void>
  openPendingLink(): Promise<void>
  dismissPendingLink(): Promise<void>
  setProviderBounds(bounds: { x: number; y: number; width: number; height: number }): Promise<void>
  onProviderStateChanged(listener: (state: ProviderState) => void): () => void
}

export interface ProviderState {
  status: 'loading' | 'ready' | 'failed'
  page: 'chatgpt' | 'sign-in'
  canGoBack: boolean
  message: string
  pendingExternalHost: string | null
  popupCount: number
  signInWarning: string | null
}

export interface CapturePrivacyState {
  requested: boolean
  enabled: boolean
  error: string | null
}

export interface DesktopWindowState {
  windowsAssist: WindowsAssistState
  highlightAssist: HighlightState
  capturePrivacy: CapturePrivacyState
  settingsOpen: boolean
  maximized: boolean
  shortcut: string
  activeShortcut: string | null
  shortcutError: string | null
  chatZoom: number
  opacity: number
  alwaysOnTop: boolean
  alwaysOnTopActive: boolean
  alwaysOnTopError: string | null
  visible: boolean
  closeToTray: boolean
  storageError: string | null
}
