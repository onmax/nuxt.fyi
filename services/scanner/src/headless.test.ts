import assert from 'node:assert/strict'
import { test } from 'node:test'
import { errors, type Page } from 'playwright'
import { navigateToPage, runWithPageBudget } from './headless.ts'

test('navigateToPage tolerates a networkidle timeout once navigated off about:blank', async () => {
  let calls = 0
  const page = {
    goto: async () => {
      calls++
      throw new errors.TimeoutError('Timeout 12000ms exceeded')
    },
    url: () => 'https://example.com/',
  } as unknown as Pick<Page, 'goto' | 'url'>

  await navigateToPage(page, 'https://example.com/')
  assert.equal(calls, 1)
})

test('navigateToPage rejects a timeout when still on about:blank', async () => {
  const page = {
    goto: async () => {
      throw new errors.TimeoutError('Timeout 12000ms exceeded')
    },
    url: () => 'about:blank',
  } as unknown as Pick<Page, 'goto' | 'url'>

  await assert.rejects(navigateToPage(page, 'https://blank.example/'), /Timeout/)
})

test('navigateToPage propagates hard navigation failures and rejects chrome-error pages', async () => {
  const errPage = {
    goto: async () => {
      throw new Error('page.goto: net::ERR_NAME_NOT_RESOLVED')
    },
    url: () => 'chrome-error://chromewebdata/',
  } as unknown as Pick<Page, 'goto' | 'url'>
  await assert.rejects(navigateToPage(errPage, 'https://bad.invalid/'), /ERR_NAME_NOT_RESOLVED/)

  const chromeErr = {
    goto: async () => null,
    url: () => 'chrome-error://chromewebdata/',
  } as unknown as Pick<Page, 'goto' | 'url'>
  await assert.rejects(navigateToPage(chromeErr, 'https://bad.invalid/'), /chrome-error:\/\//)
})

test('runWithPageBudget closes the active page when the budget expires', async () => {
  let closed = false
  let releaseHang: (() => void) | undefined

  await assert.rejects(
    runWithPageBudget(20, async (registerPage) => {
      registerPage({
        close: async () => {
          closed = true
          releaseHang?.()
        },
      })
      await new Promise<void>((resolve) => { releaseHang = resolve })
      return 'late'
    }),
    /screenshot budget of 20ms exceeded/,
  )

  assert.equal(closed, true)
})

test('runWithPageBudget rejects a page registered after the budget has already expired', async () => {
  let closed = false

  await assert.rejects(
    runWithPageBudget(10, async (registerPage) => {
      await new Promise(resolve => setTimeout(resolve, 30))
      const page = { close: async () => { closed = true } }
      try {
        registerPage(page)
        return 'late'
      }
      finally {
        await page.close()
      }
    }),
    /screenshot budget of 10ms exceeded/,
  )

  await new Promise(resolve => setTimeout(resolve, 40))
  assert.equal(closed, true)
})
