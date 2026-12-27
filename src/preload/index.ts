import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { DesktopInfo, DesktopWindowState, ProviderState } from '../shared/desktop'
import type { WorkspaceEdit, WorkspaceState } from '../shared/workspaces'
import type { WindowsAssistPreferences } from '../shared/windows-assist'

const desktopInfo: DesktopInfo = Object.freeze({
  appName: 'Context Overlay', integration: 'ChatGPT',
  copyTranscript: (text: string) => ipcRenderer.invoke('notes:copy', text),
  speechAvailable: () => ipcRenderer.invoke('notes:available'),
  armAudio: (consent: boolean) => ipcRenderer.invoke('notes:arm', consent),
  cancelAudio: () => ipcRenderer.invoke('notes:cancel'),
  transcribeAudio: (pcm: Uint8Array) => ipcRenderer.invoke('notes:transcribe', pcm),
  onAudioStop: (callback: () => void) => {
    const stop = (): void => callback()
    ipcRenderer.on('notes:stop', stop)
    return () => { ipcRenderer.removeListener('notes:stop', stop) }
  },
  getWindowState: () => ipcRenderer.invoke('window:get-state'),
  setAlwaysOnTop: (value: boolean) => ipcRenderer.invoke('window:set-always-on-top', value),
  setChatZoom: (percent: number) => ipcRenderer.invoke('window:chat-zoom', percent),
  setOpacity: (value: number) => ipcRenderer.invoke('window:set-opacity', value),
  setCaptureProtection: (value: boolean) => ipcRenderer.invoke('window:set-capture-protection', value),
  setHighlightAssist: (value: boolean) => ipcRenderer.invoke('window:set-highlight-assist', value),
  copyWindowPreview: (data: string) => ipcRenderer.invoke('visual:copy', data),
  previewWindow: (path: string) => ipcRenderer.invoke('visual:preview', path),
  cancelWindowPreview: () => ipcRenderer.invoke('visual:cancel'),
  listWindowsApps: () => ipcRenderer.invoke('windows-reading:list-apps'),
  allowWindowsAppFile: () => ipcRenderer.invoke('windows-reading:pick-app'),
  setWindowsAssist: (value: WindowsAssistPreferences) => ipcRenderer.invoke('windows-reading:set', value),
  setShortcut: (value: string) => ipcRenderer.invoke('window:set-shortcut', value),
  hideWindow: () => ipcRenderer.invoke('window:hide'),
  setSettingsOpen: (open: boolean) => ipcRenderer.invoke('window:settings', open),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  quit: () => ipcRenderer.invoke('window:quit'),
  saveSession: (id: string, draft: import('../shared/sessions').SessionDraft) => ipcRenderer.invoke('sessions:save', id, draft),
  deleteSession: (id: string, key: string) => ipcRenderer.invoke('sessions:delete', id, key),
  getWorkspaces: () => ipcRenderer.invoke('workspaces:get'),
  createWorkspace: (name: string) => ipcRenderer.invoke('workspaces:create', name),
  selectWorkspace: (id: string) => ipcRenderer.invoke('workspaces:select', id),
  updateWorkspace: (id: string, edit: WorkspaceEdit) => ipcRenderer.invoke('workspaces:update', id, edit),
  deleteWorkspace: (id: string, confirmedName: string) => ipcRenderer.invoke('workspaces:delete', id, confirmedName),
  saveWorkspaces: () => ipcRenderer.invoke('workspaces:save'),
  newWorkspaceChat: (id: string, revision: number) => ipcRenderer.invoke('context:new-chat', id, revision),
  previewContext: (id: string) => ipcRenderer.invoke('context:preview', id),
  copyContext: (token: string) => ipcRenderer.invoke('context:copy', token),
  discardContext: (token: string) => ipcRenderer.invoke('context:discard', token),
  pickWorkspaceFiles: (id: string) => ipcRenderer.invoke('files:pick', id),
  importDroppedFiles: (id: string, files: File[]) => {
    if (!Array.isArray(files) || files.length > 10) return Promise.reject(new Error('Drop up to 10 local files.'))
    const paths = files.map(file => webUtils.getPathForFile(file))
    if (paths.some(path => !path)) return Promise.reject(new Error('Drop files backed by local files on disk.'))
    return ipcRenderer.invoke('files:import', id, paths)
  },
  removeWorkspaceFile: (id: string, fileId: string) => ipcRenderer.invoke('files:remove', id, fileId),
  selectWorkspaceFile: (id: string, fileId: string, selected: boolean) => ipcRenderer.invoke('files:select', id, fileId, selected),
  previewWorkspaceFile: (id: string, fileId: string) => ipcRenderer.invoke('files:preview', id, fileId),
  showWorkspaceFile: (id: string, fileId: string) => ipcRenderer.invoke('files:show', id, fileId),
  onWorkspacesChanged: (listener: (state: WorkspaceState) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: WorkspaceState): void => listener(state)
    ipcRenderer.on('workspaces:changed', handler)
    return () => { ipcRenderer.removeListener('workspaces:changed', handler) }
  },
  getProviderState: () => ipcRenderer.invoke('provider:get-state'),
  retryChatGPT: () => ipcRenderer.invoke('provider:retry'),
  goBackInChatGPT: () => ipcRenderer.invoke('provider:back'),
  openChatGPTInBrowser: () => ipcRenderer.invoke('provider:open-browser'),
  openPendingLink: () => ipcRenderer.invoke('provider:open-link'),
  dismissPendingLink: () => ipcRenderer.invoke('provider:dismiss-link'),
  setProviderBounds: (bounds: { x: number; y: number; width: number; height: number }) => ipcRenderer.invoke('provider:bounds', bounds),
  onProviderStateChanged: (listener: (state: ProviderState) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: ProviderState): void => listener(state)
    ipcRenderer.on('provider:state-changed', handler)
    return () => { ipcRenderer.removeListener('provider:state-changed', handler) }
  },
  onWindowStateChanged: (listener: (state: DesktopWindowState) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: DesktopWindowState): void => listener(state)
    ipcRenderer.on('window:state-changed', handler)
    return () => { ipcRenderer.removeListener('window:state-changed', handler) }
  }
})
contextBridge.exposeInMainWorld('contextOverlay', desktopInfo)
