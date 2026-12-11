import assert from 'node:assert/strict'
import { test } from 'node:test'
import { errors, type Page } from 'playwright'
import { navigateToPage } from './headless.ts'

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

