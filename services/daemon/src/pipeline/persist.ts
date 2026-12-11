import { mergeDetection } from '../detection-state.ts'
import { getScan, recordCapture, recordDetection, withTransaction } from '../store.ts'
import type { ScanOutcome } from '../scan/index.ts'

/**
 * Persists a full `scanDomain` outcome (used by backfill scripts). Merges detection
 * against the stored row without allowing downgrades, keeps prior metadata on failed,
 * blocked, or held-downgrade scans, and only updates capture columns when fresh capture
 * data arrived from a clean scan without mixing a new classification onto an older image.
 */
export async function persistOutcome(outcome: ScanOutcome): Promise<void> {
  await withTransaction(async () => {
    const existing = await getScan(outcome.domain)
    const merged = mergeDetection(existing, outcome, { allowDowngrade: false })
    const preserveMetadata = outcome.outcome !== 'ok' || merged.heldDowngrade

    await recordDetection({
      domain: outcome.domain,
      isNuxt: merged.isNuxt,
      nuxtVersion: merged.nuxtVersion,
      confidence: merged.confidence,
      signals: merged.signals,
      finalUrl: outcome.finalUrl,
      title: outcome.title,
      ogImage: outcome.ogImage,
      redirectedTo: outcome.redirectedTo,
      error: outcome.error,
      outcome: outcome.outcome,
      blockSignal: outcome.blockSignal,
      httpStatus: outcome.httpStatus,
      hostingPlatform: outcome.hostingPlatform,
      hostingCdn: outcome.hostingCdn,
      preserveMetadata,
    })

    if (preserveMetadata) return

    const latest = await getScan(outcome.domain)
    const hasNewScreenshot = outcome.screenshotKey !== null
    const applyScreenshotMeta = hasNewScreenshot || !latest?.screenshot_key
    const hasCapture = hasNewScreenshot
      || outcome.ogImageKey !== null
      || (applyScreenshotMeta && (outcome.nsfwLabel !== null || outcome.vision !== null))
    if (!hasCapture) return

    const hasNewNsfw = applyScreenshotMeta && outcome.nsfwLabel !== null
    const nsfw = hasNewNsfw
      ? { label: outcome.nsfwLabel, score: outcome.nsfwScore, categories: outcome.nsfwCategories, classifiedAt: outcome.nsfwClassifiedAt }
      : hasNewScreenshot
        ? { label: null, score: null, categories: null, classifiedAt: null }
        : { label: latest?.nsfw_label ?? null, score: latest?.nsfw_score ?? null, categories: latest?.nsfw_categories ?? null, classifiedAt: latest?.nsfw_classified_at ?? null }

    await recordCapture({
      domain: outcome.domain,
      ogImage: outcome.ogImage,
      screenshotKey: outcome.screenshotKey ?? latest?.screenshot_key ?? null,
      ogImageKey: outcome.ogImageKey ?? latest?.og_image_key ?? null,
      nsfwLabel: nsfw.label,
      nsfwScore: nsfw.score,
      nsfwCategories: nsfw.categories,
      nsfwClassifiedAt: nsfw.classifiedAt,
      error: outcome.error,
      vision: applyScreenshotMeta ? outcome.vision : null,
      replaceVision: hasNewScreenshot,
    })
  })
}
