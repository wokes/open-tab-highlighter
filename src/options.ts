import type { ExtensionSettings } from './types'

const DEFAULT_SETTINGS: ExtensionSettings = {
  mode: 'whitelist',
  sites: [],
  stripParams: ['ref'],
}

async function loadSettings(): Promise<ExtensionSettings> {
  try {
    const result = await browser.storage.sync.get('settings')
    return result.settings ?? DEFAULT_SETTINGS
  } catch {
    return DEFAULT_SETTINGS
  }
}

async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await browser.storage.sync.set({ settings })
}

function updateUI(settings: ExtensionSettings): void {
  const modeSelect = document.getElementById('mode') as HTMLSelectElement
  const sitesTextarea = document.getElementById('sites') as HTMLTextAreaElement
  const sitesGroup = document.getElementById('sites-group') as HTMLDivElement
  const stripParamsTextarea = document.getElementById('stripParams') as HTMLTextAreaElement

  modeSelect.value = settings.mode
  sitesTextarea.value = settings.sites.join('\n')
  stripParamsTextarea.value = (settings.stripParams ?? ['ref']).join('\n')

  // Show/hide sites input based on mode
  sitesGroup.style.display = settings.mode === 'all' ? 'none' : 'block'
}

function getSettingsFromUI(): ExtensionSettings {
  const modeSelect = document.getElementById('mode') as HTMLSelectElement
  const sitesTextarea = document.getElementById('sites') as HTMLTextAreaElement
  const stripParamsTextarea = document.getElementById('stripParams') as HTMLTextAreaElement

  const sites = sitesTextarea.value
    .split('\n')
    .map(s => s.trim().toLowerCase())
    .filter(s => s.length > 0)

  const stripParams = stripParamsTextarea.value
    .split('\n')
    .map(s => s.trim().toLowerCase())
    .filter(s => s.length > 0)

  return {
    mode: modeSelect.value as ExtensionSettings['mode'],
    sites,
    stripParams,
  }
}

function showStatus(message: string): void {
  const status = document.getElementById('status') as HTMLSpanElement
  status.textContent = message
  setTimeout(() => {
    status.textContent = ''
  }, 2000)
}

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  const settings = await loadSettings()
  updateUI(settings)

  // Update visibility when mode changes
  const modeSelect = document.getElementById('mode') as HTMLSelectElement
  modeSelect.addEventListener('change', () => {
    const sitesGroup = document.getElementById('sites-group') as HTMLDivElement
    sitesGroup.style.display = modeSelect.value === 'all' ? 'none' : 'block'
  })

  // Save button
  const saveButton = document.getElementById('save') as HTMLButtonElement
  saveButton.addEventListener('click', async () => {
    const settings = getSettingsFromUI()
    await saveSettings(settings)
    showStatus('Saved!')
  })
})
