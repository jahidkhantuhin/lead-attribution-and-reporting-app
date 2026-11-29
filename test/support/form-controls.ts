import { DOMWrapper } from '@vue/test-utils'
import { expect, vi } from 'vitest'

export function mockVisualViewport() {
  // Happy DOM omits this optional browser global used by Vuetify overlays.
  vi.stubGlobal('visualViewport', undefined)
}

export function field(root: Element, label: string) {
  const labels = [...root.querySelectorAll('label')]
  const controls = [...root.querySelectorAll('input, textarea, select')]
  const control = controls.find(
    ({ id }) =>
      id &&
      labels.some(
        ({ htmlFor, textContent }) =>
          htmlFor === id && textContent?.trim() === label,
      ),
  )
  expect(control, 'field labelled ' + label).toBeTruthy()
  return new DOMWrapper(control!)
}

export function button(root: Element, name: string) {
  const control = [...root.querySelectorAll('button')].find(
    (element) =>
      (element.getAttribute('aria-label') || element.textContent?.trim()) ===
      name,
  )
  expect(control, 'button named ' + name).toBeTruthy()
  return new DOMWrapper(control!)
}

export async function select(root: Element, label: string, value: string) {
  await field(root, label).trigger('keydown', { key: 'ArrowDown' })
  await vi.waitFor(async () => {
    const option = [...document.querySelectorAll('[role="option"]')].find(
      (element) => element.textContent?.trim() === value,
    )
    expect(option, 'option named ' + value).toBeTruthy()
    await new DOMWrapper(option!).trigger('click')
  })
}
