export interface GetOpenUrlsRequest {
  type: 'getOpenUrls'
}

export interface GetOpenUrlsResponse {
  urls: string[]
  currentTabId: number
  stripParams: string[]
}

export interface TabsUpdatedMessage {
  type: 'tabsUpdated'
}

export interface SettingsChangedMessage {
  type: 'settingsChanged'
}

export type BackgroundMessage = GetOpenUrlsRequest

export type ContentMessage = TabsUpdatedMessage | SettingsChangedMessage

// Settings types
export type FilterMode = 'all' | 'whitelist' | 'blacklist'

export interface ExtensionSettings {
  mode: FilterMode
  sites: string[]
  stripParams: string[]
}
