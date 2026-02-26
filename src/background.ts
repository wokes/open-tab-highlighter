import type { GetOpenUrlsResponse, BackgroundMessage, ContentMessage, ExtensionSettings } from './types'

// Set of normalized URLs currently open in tabs
let openUrls = new Set<string>()
let currentStripParams: string[] = ['ref']

const DEFAULT_SETTINGS: ExtensionSettings = {
  mode: 'all',
  sites: [],
  stripParams: ['ref'],
}

/**
 * Get current settings from storage
 */
async function getSettings(): Promise<ExtensionSettings> {
  try {
    const result = await browser.storage.sync.get('settings')
    return result.settings ?? DEFAULT_SETTINGS
  } catch {
    return DEFAULT_SETTINGS
  }
}

/**
 * Save settings to storage
 */
async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await browser.storage.sync.set({ settings })
}

/**
 * Add or remove a site from the list
 */
async function toggleSite(hostname: string, action: 'whitelist' | 'blacklist' | 'remove'): Promise<void> {
  const settings = await getSettings()
  const site = hostname.toLowerCase()

  // Remove site if it exists
  settings.sites = settings.sites.filter(s => s !== site)

  if (action === 'remove') {
    // Just remove, keep current mode
  } else {
    // Add to list and set mode
    settings.sites.push(site)
    settings.mode = action
  }

  await saveSettings(settings)
  notifySettingsChanged()
}

/**
 * Notify all content scripts that settings have changed
 */
async function notifySettingsChanged(): Promise<void> {
  try {
    const tabs = await browser.tabs.query({})
    const message: ContentMessage = { type: 'settingsChanged' }

    for (const tab of tabs) {
      if (tab.id !== undefined) {
        browser.tabs.sendMessage(tab.id, message).catch(() => {})
      }
    }
  } catch (error) {
    console.error('[open-tab-highlighter] Error notifying settings change:', error)
  }
}

/**
 * Normalize URL for comparison
 * Strips specified tracking parameters
 */
function normalizeUrl(url: string, stripParams: string[] = []): string {
  try {
    const parsed = new URL(url)
    for (const param of stripParams) {
      parsed.searchParams.delete(param)
    }
    const search = parsed.searchParams.toString()
    return parsed.origin + parsed.pathname.replace(/\/$/, '') + (search ? '?' + search : '')
  } catch {
    return url
  }
}

/**
 * Update the set of open URLs from all tabs
 */
async function updateOpenUrls(): Promise<void> {
  try {
    const settings = await getSettings()
    currentStripParams = settings.stripParams ?? ['ref']

    const tabs = await browser.tabs.query({})
    openUrls = new Set(
      tabs
        .map(tab => tab.url)
        .filter((url): url is string => !!url)
        .map(url => normalizeUrl(url, currentStripParams))
    )

    // Notify all content scripts that tabs changed
    notifyContentScripts()
  } catch (error) {
    console.error('[open-tab-highlighter] Error updating open URLs:', error)
  }
}

/**
 * Notify all content scripts that the open tabs have changed
 */
async function notifyContentScripts(): Promise<void> {
  try {
    const tabs = await browser.tabs.query({})
    const message: ContentMessage = { type: 'tabsUpdated' }

    for (const tab of tabs) {
      if (tab.id !== undefined) {
        // Send to each tab, ignore errors (tab might not have content script)
        browser.tabs.sendMessage(tab.id, message).catch(() => {})
      }
    }
  } catch (error) {
    console.error('[open-tab-highlighter] Error notifying content scripts:', error)
  }
}

// Listen for tab events
browser.tabs.onCreated.addListener(() => {
  updateOpenUrls()
})

browser.tabs.onRemoved.addListener(() => {
  updateOpenUrls()
})

browser.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  // Only update when URL changes
  if (changeInfo.url) {
    updateOpenUrls()
  }
})

// Handle messages from content scripts
browser.runtime.onMessage.addListener(
  (message: BackgroundMessage, sender): Promise<GetOpenUrlsResponse> | undefined => {
    if (message.type === 'getOpenUrls') {
      return Promise.resolve({
        urls: Array.from(openUrls),
        currentTabId: sender.tab?.id ?? -1,
        stripParams: currentStripParams,
      })
    }
    return undefined
  }
)

// Create context menu items
browser.menus.create({
  id: 'whitelist-site',
  title: 'Whitelist this site',
  contexts: ['page'],
})

browser.menus.create({
  id: 'blacklist-site',
  title: 'Blacklist this site',
  contexts: ['page'],
})

browser.menus.create({
  id: 'remove-site',
  title: 'Remove site from list',
  contexts: ['page'],
})

browser.menus.create({
  id: 'separator',
  type: 'separator',
  contexts: ['page'],
})

browser.menus.create({
  id: 'open-options',
  title: 'Open settings...',
  contexts: ['page'],
})

// Handle context menu clicks
browser.menus.onClicked.addListener(async (info, tab) => {
  if (!tab?.url) return

  try {
    const hostname = new URL(tab.url).hostname

    switch (info.menuItemId) {
      case 'whitelist-site':
        await toggleSite(hostname, 'whitelist')
        break
      case 'blacklist-site':
        await toggleSite(hostname, 'blacklist')
        break
      case 'remove-site':
        await toggleSite(hostname, 'remove')
        break
      case 'open-options':
        browser.runtime.openOptionsPage()
        break
    }
  } catch (error) {
    console.error('[open-tab-highlighter] Context menu error:', error)
  }
})

// Initial load
updateOpenUrls()

console.log('[open-tab-highlighter] Background script loaded')
