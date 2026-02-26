import type { GetOpenUrlsRequest, GetOpenUrlsResponse, ContentMessage, ExtensionSettings } from './types'

const HIGHLIGHT_CLASS = 'highlight-open-link'

const DEFAULT_SETTINGS: ExtensionSettings = {
  mode: 'all',
  sites: [],
  stripParams: ['ref'],
}

// Track extension state
let isActive = false
let observer: MutationObserver | null = null

/**
 * Check if a hostname matches a site pattern (supports * wildcard)
 */
function matchesSitePattern(hostname: string, pattern: string): boolean {
  // Convert pattern to regex: *.example.com -> .*\.example\.com
  const regexPattern = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&') // Escape regex special chars except *
    .replace(/\*/g, '.*') // Convert * to .*

  const regex = new RegExp(`^${regexPattern}$`, 'i')
  return regex.test(hostname)
}

/**
 * Check if the current site should have highlighting enabled
 */
async function shouldRunOnSite(): Promise<boolean> {
  try {
    const result = await browser.storage.sync.get('settings')
    const settings: ExtensionSettings = result.settings ?? DEFAULT_SETTINGS

    if (settings.mode === 'all') {
      return true
    }

    const hostname = window.location.hostname.toLowerCase()
    const matchesList = settings.sites.some(pattern => matchesSitePattern(hostname, pattern))

    if (settings.mode === 'whitelist') {
      return matchesList
    } else {
      // blacklist
      return !matchesList
    }
  } catch (error) {
    console.error('[open-tab-highlighter] Error checking settings:', error)
    return true // Default to running if settings fail
  }
}

/**
 * Normalize URL for comparison
 * Strips specified query parameters
 */
function normalizeUrl(url: string, stripParams: string[] = []): string {
  try {
    const parsed = new URL(url, window.location.href)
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
 * Debounce function to limit how often highlighting runs
 */
function debounce<T extends (...args: any[]) => void>(
  fn: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null

  return (...args: Parameters<T>) => {
    if (timeoutId) {
      clearTimeout(timeoutId)
    }
    timeoutId = setTimeout(() => {
      fn(...args)
      timeoutId = null
    }, delay)
  }
}

/**
 * Query background script for open URLs and highlight matching links
 */
async function highlightOpenLinks(): Promise<void> {
  try {
    const request: GetOpenUrlsRequest = { type: 'getOpenUrls' }
    const response: GetOpenUrlsResponse = await browser.runtime.sendMessage(request)

    const stripParams = response.stripParams ?? ['ref']
    const openUrls = new Set(response.urls)
    const currentUrl = normalizeUrl(window.location.href, stripParams)

    // Don't highlight links to the current page
    openUrls.delete(currentUrl)

    // Find all links on the page
    const links = document.querySelectorAll<HTMLAnchorElement>('a[href]')

    for (const link of links) {
      const linkUrl = normalizeUrl(link.href, stripParams)

      if (openUrls.has(linkUrl)) {
        link.classList.add(HIGHLIGHT_CLASS)
      } else {
        link.classList.remove(HIGHLIGHT_CLASS)
      }
    }
  } catch (error) {
    console.error('[open-tab-highlighter] Error highlighting links:', error)
  }
}

// Debounced version for mutation observer
const debouncedHighlight = debounce(highlightOpenLinks, 250)

/**
 * Remove all highlights from the page
 */
function removeAllHighlights(): void {
  const links = document.querySelectorAll(`.${HIGHLIGHT_CLASS}`)
  for (const link of links) {
    link.classList.remove(HIGHLIGHT_CLASS)
  }
}

/**
 * Enable highlighting on this page
 */
function enableHighlighting(): void {
  if (isActive) return

  isActive = true
  highlightOpenLinks()

  // Watch for DOM changes (for SPAs and dynamic content)
  observer = new MutationObserver((mutations) => {
    // Check if any mutation added links
    const hasNewLinks = mutations.some(mutation => {
      if (mutation.type === 'childList') {
        for (const node of mutation.addedNodes) {
          if (node instanceof HTMLElement) {
            if (node.tagName === 'A' || node.querySelector('a')) {
              return true
            }
          }
        }
      }
      return false
    })

    if (hasNewLinks) {
      debouncedHighlight()
    }
  })

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  })

  console.log('[open-tab-highlighter] Highlighting enabled')
}

/**
 * Disable highlighting on this page
 */
function disableHighlighting(): void {
  if (!isActive) return

  isActive = false
  removeAllHighlights()

  if (observer) {
    observer.disconnect()
    observer = null
  }

  console.log('[open-tab-highlighter] Highlighting disabled')
}

/**
 * Check settings and enable/disable highlighting accordingly
 */
async function updateHighlightingState(): Promise<void> {
  const shouldRun = await shouldRunOnSite()

  if (shouldRun && !isActive) {
    enableHighlighting()
  } else if (!shouldRun && isActive) {
    disableHighlighting()
  }
}

// Listen for messages from background script (set up immediately)
browser.runtime.onMessage.addListener((message: ContentMessage) => {
  if (message.type === 'tabsUpdated' && isActive) {
    debouncedHighlight()
  } else if (message.type === 'settingsChanged') {
    updateHighlightingState()
  }
})

// Listen for storage changes (catches settings from options page)
browser.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'sync' && changes.settings) {
    updateHighlightingState()
  }
})

// Initialize extension
async function init(): Promise<void> {
  await updateHighlightingState()
}

init()
