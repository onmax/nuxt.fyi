import { mergeDetection } from '../detection-state.ts'
import { getScan, recordCapture, recordDetection, withTransaction } from '../store.ts'
import type { ScanOutcome } from '../scan/index.ts'

/**
 * Persists a full `scanDomain` outcome (used by backfill scripts). Merges detection
 * against the stored row without allowing downgrades, keeps prior metadata on failed,
 * blocked, or held-downgrade scans, and writes capture columns in the same transaction.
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
    const hasCapture = outcome.screenshotKey !== null
      || outcome.ogImageKey !== null
      || outcome.nsfwLabel !== null
      || outcome.vision !== null
    if (!hasCapture) return

    await recordCapture({
      domain: outcome.domain,
      ogImage: outcome.ogImage,
      screenshotKey: outcome.screenshotKey ?? latest?.screenshot_key ?? null,
      ogImageKey: outcome.ogImageKey ?? latest?.og_image_key ?? null,
      nsfwLabel: outcome.nsfwLabel ?? latest?.nsfw_label ?? null,
      nsfwScore: outcome.nsfwScore ?? latest?.nsfw_score ?? null,
      nsfwCategories: outcome.nsfwCategories ?? latest?.nsfw_categories ?? null,
      nsfwClassifiedAt: outcome.nsfwClassifiedAt ?? latest?.nsfw_classified_at ?? null,
      error: outcome.error,
      vision: outcome.vision,
    })
  })
}
