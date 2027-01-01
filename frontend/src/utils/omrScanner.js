/**
 * Pure-JS offline browser Canvas OMR & perspective-dewarp engine
 * for Meeting Attendance sheets:
 *   - Form 1: Member Signed Sheet (MeetingSheet.js — 34 rows x 3 cols, 100 IDs/page)
 *   - Form 2: Vice-Secretary Confirm Sheet (attendance-vice-secretary.js — 28 rows x N cols)
 *
 * SSR-safe: never references window/document/canvas at module top level.
 */

export const SIGNED_ROWS = 34
export const SIGNED_COLS = 3
export const SIGNED_PAGE_SIZE = 100
export const VICE_SEC_ROWS = 28
export const COLLECTION_MAX_ROWS_PER_PAGE = 39
export const TREASURER_ROWS_PER_COL = 25
export const TREASURER_ROWS_PER_PAGE = 50

export const DEFAULT_CORNERS = {
  tl: { x: 0.06, y: 0.14 },
  tr: { x: 0.94, y: 0.14 },
  br: { x: 0.94, y: 0.93 },
  bl: { x: 0.06, y: 0.93 },
}

export const DEFAULT_HEADER_FOOTER = {
  signed: { headerRatio: 0.032, footerRatio: 1.0 },
  "vice-sec": { headerRatio: 0.055, footerRatio: 0.955 },
  "two-col": { headerRatio: 0.024, footerRatio: 0.974 },
  collection: { headerRatio: 0.036, footerRatio: 0.961 },
  treasurer: { headerRatio: 0.0365, footerRatio: 0.9612 },
}

/**
 * Expected header bottom and footer top ratios for the 5-column
 * collectionMarking.js A4 table (head 8mm, total 8.5mm, usable rows 203mm).
 */
export function computeExpectedCollectionRatios(rowCount) {
  const n = Math.max(1, Number(rowCount) || 1)
  const rowH = Math.max(5.2, Math.min(9.0, 203 / n))
  const totalH = 8 + n * rowH + 8.5
  return {
    headerRatio: 8 / totalH,
    footerRatio: (totalH - 8.5) / totalH,
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v))
}

/**
 * Load an image File into an offscreen HTMLCanvasElement scaled to maxDim.
 */
export async function loadImageFileToCanvas(file, maxDim = 1600) {
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d")

  const drawScaled = (source, srcW, srcH) => {
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH))
    const w = Math.max(1, Math.round(srcW * scale))
    const h = Math.max(1, Math.round(srcH * scale))
    canvas.width = w
    canvas.height = h
    ctx.drawImage(source, 0, 0, w, h)
    return canvas
  }

  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file)
      const result = drawScaled(bitmap, bitmap.width, bitmap.height)
      if (typeof bitmap.close === "function") bitmap.close()
      return result
    } catch (_) {
      // Fallback to Image element
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        resolve(drawScaled(img, img.naturalWidth || img.width, img.naturalHeight || img.height))
      } catch (err) {
        reject(err)
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })
}

/**
 * Rotate a canvas 90 degrees clockwise.
 */
export function rotateCanvas90(srcCanvas) {
  const out = document.createElement("canvas")
  out.width = srcCanvas.height
  out.height = srcCanvas.width
  const ctx = out.getContext("2d")
  ctx.translate(out.width / 2, out.height / 2)
  ctx.rotate(Math.PI / 2)
  ctx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2)
  return out
}

/**
 * Auto-detect the 4 outer corners (normalized 0..1) of the thick black table border.
 * Uses quadrant extreme search on thresholded dark pixels, with safe fallback.
 */
export function detectTableCorners(canvas) {
  try {
    const w = canvas.width
    const h = canvas.height
    const scale = Math.min(1, 360 / Math.max(w, h))
    const sw = Math.max(32, Math.round(w * scale))
    const sh = Math.max(32, Math.round(h * scale))

    const tmp = document.createElement("canvas")
    tmp.width = sw
    tmp.height = sh
    const tctx = tmp.getContext("2d")
    tctx.drawImage(canvas, 0, 0, sw, sh)
    const data = tctx.getImageData(0, 0, sw, sh).data

    // Grayscale + global brightness sample
    const gray = new Uint8Array(sw * sh)
    let sum = 0
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const g = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
      gray[p] = g
      sum += g
    }
    const mean = sum / gray.length
    const threshold = clamp(mean * 0.62, 55, 145)

    // Ignore very edge 2% (dark background/desk edges)
    const padX = Math.max(2, Math.round(sw * 0.02))
    const padY = Math.max(2, Math.round(sh * 0.02))

    // Track extreme dark pixels in each quadrant using diagonal scores
    // For table corners:
    //   TL minimizes (x + y)
    //   TR maximizes (x - y)
    //   BR maximizes (x + y)
    //   BL minimizes (x - y)
    let tl = null, tlScore = Infinity
    let tr = null, trScore = -Infinity
    let br = null, brScore = -Infinity
    let bl = null, blScore = Infinity

    // Require local neighborhood density so isolated specks or corner fiducials don't dominate
    // (Table corners have thick horizontal + vertical dark border segments extending inward)
    const isTableCornerPixel = (x, y, dx, dy) => {
      if (gray[y * sw + x] >= threshold) return false
      const span = Math.max(5, Math.round(Math.min(sw, sh) * 0.04))
      let horizHits = 0
      let vertHits = 0
      for (let k = 1; k <= span; k++) {
        const hx = x + dx * k
        const vy = y + dy * k
        if (hx >= 0 && hx < sw && gray[y * sw + hx] < threshold) horizHits++
        if (vy >= 0 && vy < sh && gray[vy * sw + x] < threshold) vertHits++
      }
      return horizHits >= span * 0.55 && vertHits >= span * 0.55
    }

    const midX = sw / 2
    const midY = sh / 2

    for (let y = padY; y < sh - padY; y++) {
      for (let x = padX; x < sw - padX; x++) {
        if (gray[y * sw + x] >= threshold) continue
        if (x < midX && y < midY) {
          const s = x + y
          if (s < tlScore && isTableCornerPixel(x, y, 1, 1)) {
            tlScore = s
            tl = { x: x / sw, y: y / sh }
          }
        } else if (x >= midX && y < midY) {
          const s = x - y
          if (s > trScore && isTableCornerPixel(x, y, -1, 1)) {
            trScore = s
            tr = { x: x / sw, y: y / sh }
          }
        } else if (x >= midX && y >= midY) {
          const s = x + y
          if (s > brScore && isTableCornerPixel(x, y, -1, -1)) {
            brScore = s
            br = { x: x / sw, y: y / sh }
          }
        } else if (x < midX && y >= midY) {
          const s = x - y
          if (s < blScore && isTableCornerPixel(x, y, 1, -1)) {
            blScore = s
            bl = { x: x / sw, y: y / sh }
          }
        }
      }
    }

    if (!tl || !tr || !br || !bl) {
      return { ...DEFAULT_CORNERS }
    }

    // Sanity check: detected quad should cover at least 35% of width & height
    const minTopW = Math.hypot(tr.x - tl.x, tr.y - tl.y)
    const minBotW = Math.hypot(br.x - bl.x, br.y - bl.y)
    const minLeftH = Math.hypot(bl.x - tl.x, bl.y - tl.y)
    const minRightH = Math.hypot(br.x - tr.x, br.y - tr.y)
    if (minTopW < 0.35 || minBotW < 0.35 || minLeftH < 0.35 || minRightH < 0.35) {
      return { ...DEFAULT_CORNERS }
    }

    return { tl, tr, br, bl }
  } catch (_) {
    return { ...DEFAULT_CORNERS }
  }
}

/**
 * Solve 8x8 linear system A * x = b using Gaussian elimination with partial pivoting.
 */
function solveLinear8(A, b) {
  const n = 8
  const M = A.map((row, i) => [...row, b[i]])

  for (let col = 0; col < n; col++) {
    let pivotRow = col
    let maxAbs = Math.abs(M[col][col])
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col])
      if (v > maxAbs) {
        maxAbs = v
        pivotRow = r
      }
    }
    if (maxAbs < 1e-12) return null
    if (pivotRow !== col) {
      const tmp = M[col]
      M[col] = M[pivotRow]
      M[pivotRow] = tmp
    }

    const pivot = M[col][col]
    for (let c = col; c <= n; c++) M[col][c] /= pivot

    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const factor = M[r][col]
      if (factor === 0) continue
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c]
      }
    }
  }

  return M.map((row) => row[n])
}

/**
 * Compute 3x3 homography matrix (row-major 9-element array) mapping srcPts -> dstPts.
 * srcPts and dstPts are arrays of 4 {x, y} points.
 */
export function computeHomography(srcPts, dstPts) {
  const A = []
  const b = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = srcPts[i]
    const { x: u, y: v } = dstPts[i]
    A.push([x, y, 1, 0, 0, 0, -x * u, -y * u])
    b.push(u)
    A.push([0, 0, 0, x, y, 1, -x * v, -y * v])
    b.push(v)
  }
  const h = solveLinear8(A, b)
  if (!h) return null
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1]
}

/**
 * Apply a 3x3 homography matrix H to point (x, y).
 */
export function applyHomography(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8]
  return {
    x: (H[0] * x + H[1] * y + H[2]) / w,
    y: (H[3] * x + H[4] * y + H[5]) / w,
  }
}

/**
 * Perspective-warp srcCanvas using normalized corners { tl, tr, br, bl }
 * into an output canvas of dimensions (outW x outH) with bilinear sampling.
 */
export function warpPerspective(srcCanvas, corners, outW = 900, outH = 1200) {
  const sw = srcCanvas.width
  const sh = srcCanvas.height
  const sctx = srcCanvas.getContext("2d")
  const srcData = sctx.getImageData(0, 0, sw, sh).data

  const srcPts = [
    { x: corners.tl.x * sw, y: corners.tl.y * sh },
    { x: corners.tr.x * sw, y: corners.tr.y * sh },
    { x: corners.br.x * sw, y: corners.br.y * sh },
    { x: corners.bl.x * sw, y: corners.bl.y * sh },
  ]
  const dstPts = [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 },
  ]

  // Inverse mapping: dst -> src
  const Hinv = computeHomography(dstPts, srcPts)
  const out = document.createElement("canvas")
  out.width = outW
  out.height = outH
  const octx = out.getContext("2d")
  const outImg = octx.createImageData(outW, outH)
  const dst = outImg.data

  if (!Hinv) {
    octx.drawImage(srcCanvas, 0, 0, outW, outH)
    return out
  }

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const w = Hinv[6] * x + Hinv[7] * y + Hinv[8]
      const sx = (Hinv[0] * x + Hinv[1] * y + Hinv[2]) / w
      const sy = (Hinv[3] * x + Hinv[4] * y + Hinv[5]) / w
      const di = (y * outW + x) * 4

      if (sx >= 0 && sx < sw - 1 && sy >= 0 && sy < sh - 1) {
        const x0 = sx | 0
        const y0 = sy | 0
        const fx = sx - x0
        const fy = sy - y0
        const i00 = (y0 * sw + x0) * 4
        const i10 = i00 + 4
        const i01 = i00 + sw * 4
        const i11 = i01 + 4
        const w00 = (1 - fx) * (1 - fy)
        const w10 = fx * (1 - fy)
        const w01 = (1 - fx) * fy
        const w11 = fx * fy

        dst[di] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11
        dst[di + 1] = srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11
        dst[di + 2] = srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11
        dst[di + 3] = 255
      } else {
        dst[di] = 255
        dst[di + 1] = 255
        dst[di + 2] = 255
        dst[di + 3] = 255
      }
    }
  }

  octx.putImageData(outImg, 0, 0)
  return out
}

/**
 * Detect header bottom border (and footer top border for Vice-Sec / Two-Col sheets)
 * via horizontal dark-pixel projection on a warped table canvas.
 */
export function detectHeaderFooterRatios(warpedCanvas, sheetType = "signed", options = {}) {
  const isCollection = sheetType === "collection"
  const expectedCollection = isCollection
    ? computeExpectedCollectionRatios(options?.rowCount)
    : null
  const defaults = isCollection
    ? expectedCollection
    : DEFAULT_HEADER_FOOTER[sheetType] || DEFAULT_HEADER_FOOTER.signed
  try {
    const w = warpedCanvas.width
    const h = warpedCanvas.height
    const data = warpedCanvas.getContext("2d").getImageData(0, 0, w, h).data

    const isTreasurer = sheetType === "treasurer"
    const isTwoCol = sheetType === "two-col" || isTreasurer
    const rowDark = new Float32Array(h)
    const rowDarkRight = isTwoCol ? new Float32Array(h) : null

    for (let y = 0; y < h; y++) {
      let dark = 0
      let total = 0
      let darkR = 0
      let totalR = 0
      for (let x = Math.round(w * 0.04); x < Math.round(w * 0.96); x += 2) {
        if (isTwoCol && x > Math.round(w * 0.47) && x < Math.round(w * 0.53)) {
          continue
        }
        const i = (y * w + x) * 4
        const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
        const isDark = g < 145
        if (isDark) dark++
        total++
        if (isTwoCol && x >= Math.round(w * 0.52)) {
          if (isDark) darkR++
          totalR++
        }
      }
      rowDark[y] = total > 0 ? dark / total : 0
      if (isTwoCol) {
        rowDarkRight[y] = totalR > 0 ? darkR / totalR : 0
      }
    }

    // Header bottom thick border search window
    const hMinFrac = isCollection
      ? clamp(expectedCollection.headerRatio - 0.025, 0.01, 0.14)
      : isTreasurer
        ? 0.015
        : sheetType === "vice-sec"
          ? 0.032
          : isTwoCol
            ? 0.012
            : 0.018
    const hMaxFrac = isCollection
      ? clamp(expectedCollection.headerRatio + 0.025, 0.02, 0.18)
      : isTreasurer
        ? 0.085
        : sheetType === "vice-sec"
          ? 0.095
          : isTwoCol
            ? 0.075
            : 0.068
    const hMin = Math.round(h * hMinFrac)
    const hMax = Math.round(h * hMaxFrac)
    let bestHY = -1
    let bestHVal = 0.35
    for (let y = hMin; y <= hMax; y++) {
      if (rowDark[y] > bestHVal) {
        bestHVal = rowDark[y]
        bestHY = y
      }
    }
    const headerRatio = bestHY !== -1 ? bestHY / h : defaults.headerRatio

    let footerRatio = defaults.footerRatio
    if (sheetType === "vice-sec" || isTwoCol || isCollection) {
      const fMin = Math.round(
        h *
          (isCollection
            ? clamp(expectedCollection.footerRatio - 0.025, 0.78, 0.985)
            : isTreasurer
              ? 0.90
              : isTwoCol
                ? 0.91
                : 0.90)
      )
      const fMax = Math.round(
        h *
          (isCollection
            ? clamp(expectedCollection.footerRatio + 0.025, 0.80, 0.992)
            : isTwoCol
              ? 0.99
              : 0.985)
      )
      const profile = isTwoCol ? rowDarkRight : rowDark
      let bestFY = -1
      let bestFVal = 0.35
      for (let y = fMin; y <= fMax; y++) {
        if (profile[y] > bestFVal) {
          bestFVal = profile[y]
          bestFY = y
        }
      }
      if (bestFY !== -1) footerRatio = bestFY / h
    }

    return { headerRatio, footerRatio }
  } catch (_) {
    return { ...defaults }
  }
}

/**
 * Compute adaptive local ink ratio inside pixel rect { x, y, w, h }.
 * Estimates local paper brightness (85th percentile luminance) so shadows cancel out.
 */
export function measureCellInk(imgData, imgW, imgH, rect, darkDelta = 42) {
  const x0 = clamp(Math.floor(rect.x), 0, imgW - 1)
  const y0 = clamp(Math.floor(rect.y), 0, imgH - 1)
  const x1 = clamp(Math.ceil(rect.x + rect.w), x0 + 1, imgW)
  const y1 = clamp(Math.ceil(rect.y + rect.h), y0 + 1, imgH)

  const hist = new Uint32Array(256)
  let count = 0
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * imgW + x) * 4
      const g = Math.round(0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2])
      hist[g]++
      count++
    }
  }
  if (count === 0) return { inkRatio: 0, bg: 255 }

  // 85th percentile brightness represents local blank paper
  const target = Math.floor(count * 0.85)
  let acc = 0
  let bg = 220
  for (let g = 0; g < 256; g++) {
    acc += hist[g]
    if (acc >= target) {
      bg = g
      break
    }
  }

  const cutoff = Math.max(35, Math.min(200, bg - darkDelta))
  let darkCount = 0
  for (let g = 0; g < cutoff; g++) {
    darkCount += hist[g]
  }
  return { inkRatio: darkCount / count, bg }
}

/**
 * Map sensitivity slider (1 = strict / needs more ink, 10 = very sensitive) to thresholds.
 */
function getThresholds(sheetType, sensitivity = 5) {
  const s = clamp(Number(sensitivity) || 5, 1, 10)
  // Higher sensitivity => lower inkRatio needed
  const factor = 1.65 - (s - 1) * 0.12 // 1.65 at s=1 -> 0.57 at s=10
  if (sheetType === "vice-sec" || sheetType === "two-col") {
    return {
      darkDelta: Math.round(48 - (s - 5) * 2.5),
      presentRatio: 0.042 * factor,
      uncertainRatio: 0.018 * factor,
    }
  }
  // Signed sheet: freehand signature inside larger box
  return {
    darkDelta: Math.round(44 - (s - 5) * 2.5),
    presentRatio: 0.032 * factor,
    uncertainRatio: 0.013 * factor,
  }
}

/**
 * Pure helper mapping a MeetingSheet cell (pageIndex, col, row) to member_id.
 */
export function getSignedSheetSlotId(pageIndex, col, row) {
  return (pageIndex - 1) * SIGNED_PAGE_SIZE + col * SIGNED_ROWS + row + 1
}

/**
 * Pure helper mapping a Vice-Secretary Confirm Sheet cell (col, row) to member_id.
 */
export function getViceSecSlotId(col, row) {
  return col * VICE_SEC_ROWS + row + 1
}

/**
 * Group active member IDs into fixed 100-ID pages matching
 * FuneralAttendanceSheet.js and CommonWorkAttendanceSheet.js.
 */
export function groupActiveIdsIntoPages(activeMemberIds = [], pageSize = 100) {
  const uniqueSorted = Array.from(
    new Set(
      (activeMemberIds || [])
        .map(Number)
        .filter((id) => Number.isFinite(id) && id > 0)
    )
  ).sort((a, b) => a - b)

  if (uniqueSorted.length === 0) return []

  const maxId = uniqueSorted[uniqueSorted.length - 1]
  const totalBuckets = Math.max(1, Math.ceil(maxId / pageSize))
  const pages = []

  for (let i = 0; i < totalBuckets; i++) {
    const startId = i * pageSize + 1
    const endId = (i + 1) * pageSize
    const pageMembers = uniqueSorted.filter((id) => id >= startId && id <= endId)
    if (pageMembers.length > 0) {
      const mid = Math.floor(pageMembers.length / 2)
      pages.push({
        pageNumber: pages.length + 1,
        startId,
        endId,
        range: `${startId}-${endId}`,
        memberIds: pageMembers,
        leftIds: pageMembers.slice(0, mid),
        rightIds: pageMembers.slice(mid),
      })
    }
  }

  return pages
}

/**
 * Analyze a warped Two-Column Attendance Sheet
 * (FuneralAttendanceSheet.js & CommonWorkAttendanceSheet.js).
 */
export function analyzeTwoColumnSheet({
  warpedCanvas,
  pageMemberIds = [],
  exemptMemberSet = new Set(),
  headerRatio = DEFAULT_HEADER_FOOTER["two-col"].headerRatio,
  footerRatio = DEFAULT_HEADER_FOOTER["two-col"].footerRatio,
  boxOffsetX = 0,
  sensitivity = 5,
}) {
  const sorted = Array.from(
    new Set(
      (pageMemberIds || [])
        .map(Number)
        .filter((id) => Number.isFinite(id) && id > 0)
    )
  ).sort((a, b) => a - b)

  if (sorted.length === 0) return []

  const W = warpedCanvas.width
  const H = warpedCanvas.height
  const imgData = warpedCanvas.getContext("2d").getImageData(0, 0, W, H).data
  const { darkDelta, presentRatio, uncertainRatio } = getThresholds("two-col", sensitivity)

  const mid = Math.floor(sorted.length / 2)
  const leftIds = sorted.slice(0, mid)
  const rightIds = sorted.slice(mid)
  const maxRows = Math.max(1, leftIds.length, rightIds.length)

  const bodyTop = H * clamp(headerRatio, 0.008, 0.14)
  const bodyBottom = H * clamp(footerRatio, 0.80, 1.0)
  const bodyH = Math.max(10, bodyBottom - bodyTop)
  const rowH = bodyH / maxRows

  // Two side-by-side half-tables with ~8px gap (1.1% of combined width)
  const halfW = W * 0.4945
  const halfStarts = [0, W * 0.5055]
  const boxCenterFrac = clamp(0.893 + (Number(boxOffsetX) || 0), 0.78, 0.97)
  const boxW = halfW * 0.0472
  const boxH = rowH * 0.708
  // Inset 20% inside each side of the 17px x 17px box to exclude the 1.5px black border
  const sampleW = Math.max(4, boxW * 0.60)
  const sampleH = Math.max(4, boxH * 0.60)

  const columns = [leftIds, rightIds]
  const cells = []

  for (let side = 0; side < columns.length; side++) {
    const sideIds = columns[side]
    const xStart = halfStarts[side]
    for (let r = 0; r < sideIds.length; r++) {
      const memberId = sideIds[r]
      const rowTop = bodyTop + r * rowH
      const boxRect = {
        x: xStart / W,
        y: rowTop / H,
        w: halfW / W,
        h: rowH / H,
      }

      const sampleCenterX = xStart + halfW * boxCenterFrac
      const sampleCenterY = rowTop + rowH * 0.5
      const sampleRectPx = {
        x: sampleCenterX - sampleW / 2,
        y: sampleCenterY - sampleH / 2,
        w: sampleW,
        h: sampleH,
      }

      const { inkRatio } = measureCellInk(imgData, W, H, sampleRectPx, darkDelta)
      let status = "absent"
      if (inkRatio >= presentRatio) status = "present"
      else if (inkRatio >= uncertainRatio) status = "uncertain"

      cells.push({
        memberId,
        col: side,
        row: r,
        boxRect,
        sampleRect: {
          x: sampleRectPx.x / W,
          y: sampleRectPx.y / H,
          w: sampleRectPx.w / W,
          h: sampleRectPx.h / H,
        },
        inkRatio,
        status,
        isExempt: exemptMemberSet.has(memberId),
      })
    }
  }

  return cells
}

/**
 * Analyze a warped Member Signed Sheet (MeetingSheet.js — 34 rows x 3 cols).
 */
export function analyzeSignedSheet({
  warpedCanvas,
  pageIndex = 1,
  activeMemberSet = new Set(),
  exemptMemberSet = new Set(),
  headerRatio = DEFAULT_HEADER_FOOTER.signed.headerRatio,
  sensitivity = 5,
}) {
  const W = warpedCanvas.width
  const H = warpedCanvas.height
  const imgData = warpedCanvas.getContext("2d").getImageData(0, 0, W, H).data
  const { darkDelta, presentRatio, uncertainRatio } = getThresholds("signed", sensitivity)

  const bodyTop = H * clamp(headerRatio, 0.005, 0.15)
  const bodyH = H - bodyTop
  const rowH = bodyH / SIGNED_ROWS
  const pairW = W / SIGNED_COLS
  const maxPageId = pageIndex * SIGNED_PAGE_SIZE

  const cells = []
  for (let c = 0; c < SIGNED_COLS; c++) {
    for (let r = 0; r < SIGNED_ROWS; r++) {
      const memberId = getSignedSheetSlotId(pageIndex, c, r)
      if (memberId > maxPageId) continue
      if (!activeMemberSet.has(memberId)) continue

      const isExempt = exemptMemberSet.has(memberId)
      const boxRect = {
        x: (c * pairW + pairW * 0.25) / W,
        y: (bodyTop + r * rowH) / H,
        w: (pairW * 0.75) / W,
        h: rowH / H,
      }
      // For "Attendance free" rows, skip the left pre-printed text label
      const startFrac = isExempt ? 0.62 : 0.30
      const sampleRect = {
        x: c * pairW + pairW * startFrac,
        y: bodyTop + r * rowH + rowH * 0.18,
        w: pairW * (0.96 - startFrac),
        h: rowH * 0.64,
      }

      const { inkRatio } = measureCellInk(imgData, W, H, sampleRect, darkDelta)
      let status = "absent"
      if (inkRatio >= presentRatio) status = "present"
      else if (inkRatio >= uncertainRatio) status = "uncertain"

      cells.push({
        memberId,
        col: c,
        row: r,
        boxRect,
        sampleRect: {
          x: sampleRect.x / W,
          y: sampleRect.y / H,
          w: sampleRect.w / W,
          h: sampleRect.h / H,
        },
        inkRatio,
        status,
        isExempt,
      })
    }
  }

  return cells
}

/**
 * Analyze a warped Vice-Secretary Confirm Sheet (attendance-vice-secretary.js — 28 rows x N cols).
 */
export function analyzeViceSecSheet({
  warpedCanvas,
  maxMemberId = 280,
  activeMemberSet = new Set(),
  exemptMemberSet = new Set(),
  headerRatio = DEFAULT_HEADER_FOOTER["vice-sec"].headerRatio,
  footerRatio = DEFAULT_HEADER_FOOTER["vice-sec"].footerRatio,
  sensitivity = 5,
}) {
  const W = warpedCanvas.width
  const H = warpedCanvas.height
  const imgData = warpedCanvas.getContext("2d").getImageData(0, 0, W, H).data
  const { darkDelta, presentRatio, uncertainRatio } = getThresholds("vice-sec", sensitivity)

  const cols = Math.max(1, Math.ceil(Math.max(maxMemberId, 1) / VICE_SEC_ROWS))
  const bodyTop = H * clamp(headerRatio, 0.01, 0.18)
  const bodyBottom = H * clamp(footerRatio, 0.75, 1.0)
  const bodyH = Math.max(10, bodyBottom - bodyTop)
  const rowH = bodyH / VICE_SEC_ROWS
  const colW = W / cols

  const cells = []
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < VICE_SEC_ROWS; r++) {
      const memberId = getViceSecSlotId(c, r)
      if (!activeMemberSet.has(memberId)) continue

      const isExempt = exemptMemberSet.has(memberId)
      const boxRect = {
        x: (c * colW) / W,
        y: (bodyTop + r * rowH) / H,
        w: colW / W,
        h: rowH / H,
      }

      // Tick box (19px x 19px) sits on the right side of each column cell
      const boxSizePx = Math.min(colW * 0.34, rowH * 0.62)
      const boxRight = (c + 1) * colW - colW * 0.08
      const boxLeft = boxRight - boxSizePx
      const boxTop = bodyTop + r * rowH + (rowH - boxSizePx) / 2

      // Inset 22% inside the square to exclude the 1.5px black printed outline
      const inset = boxSizePx * 0.22
      const sampleRect = {
        x: boxLeft + inset,
        y: boxTop + inset,
        w: Math.max(4, boxSizePx - inset * 2),
        h: Math.max(4, boxSizePx - inset * 2),
      }

      const { inkRatio } = measureCellInk(imgData, W, H, sampleRect, darkDelta)
      let status = "absent"
      if (inkRatio >= presentRatio) status = "present"
      else if (inkRatio >= uncertainRatio) status = "uncertain"

      cells.push({
        memberId,
        col: c,
        row: r,
        boxRect,
        sampleRect: {
          x: sampleRect.x / W,
          y: sampleRect.y / H,
          w: sampleRect.w / W,
          h: sampleRect.h / H,
        },
        inkRatio,
        status,
        isExempt,
      })
    }
  }

  return cells
}

/**
 * Render warpedCanvas + colored tap-to-verify cell overlays onto displayCanvas.
 */
export function drawOmrOverlay(displayCanvas, warpedCanvas, cells, presentSet) {
  const W = warpedCanvas.width
  const H = warpedCanvas.height
  displayCanvas.width = W
  displayCanvas.height = H
  const ctx = displayCanvas.getContext("2d")
  ctx.drawImage(warpedCanvas, 0, 0)

  ctx.lineWidth = Math.max(1.5, W / 550)
  for (const cell of cells) {
    const isPresent = presentSet.has(cell.memberId)
    const isUncertain = cell.status === "uncertain"
    const rx = cell.sampleRect.x * W
    const ry = cell.sampleRect.y * H
    const rw = cell.sampleRect.w * W
    const rh = cell.sampleRect.h * H

    if (isPresent) {
      ctx.fillStyle = "rgba(46, 125, 50, 0.30)"
      ctx.strokeStyle = "#1b5e20"
      ctx.setLineDash([])
      ctx.fillRect(rx, ry, rw, rh)
      ctx.strokeRect(rx, ry, rw, rh)
    } else if (isUncertain) {
      ctx.fillStyle = "rgba(237, 108, 2, 0.30)"
      ctx.strokeStyle = "#e65100"
      ctx.setLineDash([4, 3])
      ctx.fillRect(rx, ry, rw, rh)
      ctx.strokeRect(rx, ry, rw, rh)
    } else {
      ctx.strokeStyle = "rgba(211, 47, 47, 0.35)"
      ctx.setLineDash([3, 3])
      ctx.strokeRect(rx, ry, rw, rh)
    }
  }
  ctx.setLineDash([])
}

/**
 * Hit-test normalized coordinates (0..1) on the warped overlay canvas.
 */
export function hitTestCell(cells, normX, normY) {
  for (const cell of cells) {
    const r = cell.boxRect
    if (normX >= r.x && normX <= r.x + r.w && normY >= r.y && normY <= r.y + r.h) {
      return cell
    }
  }
  return null
}

/**
 * Group extra-donation area members into A4 pages matching collectionMarking.js.
 */
export function groupCollectionMembersIntoPages(
  members = [],
  rowsPerPage = COLLECTION_MAX_ROWS_PER_PAGE
) {
  const sorted = [...(members || [])].sort(
    (a, b) => Number(a?.member_id || 0) - Number(b?.member_id || 0)
  )
  if (sorted.length === 0) return []

  const size = Math.max(1, Number(rowsPerPage) || COLLECTION_MAX_ROWS_PER_PAGE)
  const pages = []
  for (let i = 0; i < sorted.length; i += size) {
    const slice = sorted.slice(i, i + size)
    const firstId = slice[0]?.member_id ?? "-"
    const lastId = slice[slice.length - 1]?.member_id ?? "-"
    pages.push({
      pageNumber: pages.length + 1,
      members: slice,
      memberIds: slice.map((m) => Number(m.member_id)),
      range: `${firstId}-${lastId}`,
      count: slice.length,
    })
  }
  return pages
}

/**
 * Analyze a warped 5-column Funeral Extra Donation Collection sheet
 * (collectionMarking.js: # 7% | ID 13% | Name 46% | Money 20% | Coconut 14%).
 */
export function analyzeCollectionSheet({
  warpedCanvas,
  pageMembers = [],
  headerRatio = DEFAULT_HEADER_FOOTER.collection.headerRatio,
  footerRatio = DEFAULT_HEADER_FOOTER.collection.footerRatio,
  colOffsetX = 0,
  sensitivity = 5,
}) {
  const list = Array.isArray(pageMembers) ? pageMembers : []
  if (!warpedCanvas || list.length === 0) return []

  const W = warpedCanvas.width
  const H = warpedCanvas.height
  const imgData = warpedCanvas.getContext("2d").getImageData(0, 0, W, H).data

  const s = clamp(Number(sensitivity) || 5, 1, 10)
  const factor = 1.65 - (s - 1) * 0.12

  const moneyDarkDelta = Math.round(44 - (s - 5) * 2.5)
  const moneyPresentRatio = 0.020 * factor
  const moneyUncertainRatio = 0.008 * factor

  const coconutDarkDelta = Math.round(48 - (s - 5) * 2.5)
  const coconutPresentRatio = 0.042 * factor
  const coconutUncertainRatio = 0.018 * factor

  const n = list.length
  const bodyTop = H * clamp(headerRatio, 0.008, 0.18)
  const bodyBottom = H * clamp(footerRatio, 0.78, 0.995)
  const bodyH = Math.max(10, bodyBottom - bodyTop)
  const rowH = bodyH / n

  const rowMm = Math.max(5.2, Math.min(9.0, 203 / Math.max(1, n)))
  const expectedTotalH = 8 + Math.max(1, n) * rowMm + 8.5
  const checkboxMm = Math.max(3.4, Math.min(4.4, rowMm - 1.6))
  const boxW = (checkboxMm / 176) * W
  const boxH = (checkboxMm / expectedTotalH) * H
  const coconutSampleW = Math.max(4, boxW * 0.52)
  const coconutSampleH = Math.max(4, boxH * 0.52)

  const offset = Number(colOffsetX) || 0
  const moneyX = clamp(0.66 + offset, 0.58, 0.74)
  const coconutX = clamp(0.86 + offset, 0.78, 0.92)

  const results = []
  for (let r = 0; r < n; r++) {
    const member = list[r]
    const memberId = Number(member.member_id)
    const rowTop = bodyTop + r * rowH

    const rowRect = {
      x: 0,
      y: rowTop / H,
      w: 1,
      h: rowH / H,
    }
    const moneyBoxRect = {
      x: moneyX,
      y: rowTop / H,
      w: 0.20,
      h: rowH / H,
    }
    const moneySampleRectPx = {
      x: (moneyX + 0.02) * W,
      y: rowTop + 0.18 * rowH,
      w: 0.16 * W,
      h: 0.64 * rowH,
    }
    const coconutBoxRect = {
      x: coconutX,
      y: rowTop / H,
      w: 0.14,
      h: rowH / H,
    }
    const coconutCenterX = (coconutX + 0.07) * W
    const coconutCenterY = rowTop + 0.5 * rowH
    const coconutSampleRectPx = {
      x: coconutCenterX - coconutSampleW / 2,
      y: coconutCenterY - coconutSampleH / 2,
      w: coconutSampleW,
      h: coconutSampleH,
    }

    const { inkRatio: moneyInkRatio } = measureCellInk(
      imgData,
      W,
      H,
      moneySampleRectPx,
      moneyDarkDelta
    )
    const { inkRatio: coconutInkRatio } = measureCellInk(
      imgData,
      W,
      H,
      coconutSampleRectPx,
      coconutDarkDelta
    )

    let moneyStatus = "empty"
    if (moneyInkRatio >= moneyPresentRatio) moneyStatus = "marked"
    else if (moneyInkRatio >= moneyUncertainRatio) moneyStatus = "uncertain"

    let coconutStatus = "empty"
    if (coconutInkRatio >= coconutPresentRatio) coconutStatus = "marked"
    else if (coconutInkRatio >= coconutUncertainRatio) coconutStatus = "uncertain"

    results.push({
      memberId,
      name: member.name || "",
      row: r,
      rowRect,
      moneyBoxRect,
      moneySampleRect: {
        x: moneySampleRectPx.x / W,
        y: moneySampleRectPx.y / H,
        w: moneySampleRectPx.w / W,
        h: moneySampleRectPx.h / H,
      },
      coconutBoxRect,
      coconutSampleRect: {
        x: coconutSampleRectPx.x / W,
        y: coconutSampleRectPx.y / H,
        w: coconutSampleRectPx.w / W,
        h: coconutSampleRectPx.h / H,
      },
      moneyInkRatio,
      coconutInkRatio,
      moneyStatus,
      coconutStatus,
    })
  }

  return results
}

/**
 * Render warped collection sheet + interactive OMR overlays onto displayCanvas.
 */
export function drawCollectionOmrOverlay(
  displayCanvas,
  warpedCanvas,
  analyzedRows,
  marksMap
) {
  const W = warpedCanvas.width
  const H = warpedCanvas.height
  displayCanvas.width = W
  displayCanvas.height = H
  const ctx = displayCanvas.getContext("2d")
  ctx.drawImage(warpedCanvas, 0, 0)

  ctx.lineWidth = Math.max(1.5, W / 520)

  const drawBox = (rect, isMarked, isUncertain) => {
    const rx = rect.x * W
    const ry = rect.y * H
    const rw = rect.w * W
    const rh = rect.h * H

    if (isMarked) {
      ctx.fillStyle = "rgba(46, 125, 50, 0.28)"
      ctx.strokeStyle = "#1b5e20"
      ctx.setLineDash([])
      ctx.fillRect(rx, ry, rw, rh)
      ctx.strokeRect(rx, ry, rw, rh)
    } else if (isUncertain) {
      ctx.fillStyle = "rgba(237, 108, 2, 0.28)"
      ctx.strokeStyle = "#e65100"
      ctx.setLineDash([4, 3])
      ctx.fillRect(rx, ry, rw, rh)
      ctx.strokeRect(rx, ry, rw, rh)
    } else {
      ctx.strokeStyle = "rgba(211, 47, 47, 0.42)"
      ctx.setLineDash([3, 3])
      ctx.strokeRect(rx, ry, rw, rh)
    }
  }

  for (const row of analyzedRows || []) {
    const mark = marksMap?.get?.(row.memberId) || {
      moneyMarked: false,
      coconutMarked: false,
    }
    const moneyMarked = Boolean(mark.moneyMarked)
    const coconutMarked = Boolean(mark.coconutMarked)

    drawBox(row.moneySampleRect, moneyMarked, row.moneyStatus === "uncertain")
    drawBox(row.coconutSampleRect, coconutMarked, row.coconutStatus === "uncertain")

    // Left-edge status bar
    let barColor = "#dc2626" // unpaid
    if (moneyMarked && coconutMarked) barColor = "#16a34a" // coconut_and_cash
    else if (moneyMarked && !coconutMarked) barColor = "#2563eb" // cash_only
    else if (!moneyMarked && coconutMarked) barColor = "#ea580c" // coconut_only

    ctx.setLineDash([])
    ctx.fillStyle = barColor
    ctx.fillRect(0, row.rowRect.y * H + 1, 6, Math.max(2, row.rowRect.h * H - 2))
  }
  ctx.setLineDash([])
}

/**
 * Hit-test normalized coordinates (0..1) on the collection OMR overlay canvas.
 */
export function hitTestCollectionCell(analyzedRows, normX, normY) {
  for (const row of analyzedRows || []) {
    const m = row.moneyBoxRect
    if (normX >= m.x && normX <= m.x + m.w && normY >= m.y && normY <= m.y + m.h) {
      return { memberId: row.memberId, field: "money", row }
    }
    const c = row.coconutBoxRect
    if (normX >= c.x && normX <= c.x + c.w && normY >= c.y && normY <= c.y + c.h) {
      return { memberId: row.memberId, field: "coconut", row }
    }
  }
  return null
}

/**
 * Crop each row's handwritten Money + Coconut columns from warpedCanvas
 * as compact JPEG data URLs for side-by-side human verification.
 */
export function extractCollectionRowCrops(warpedCanvas, analyzedRows) {
  const crops = {}
  if (!warpedCanvas || !Array.isArray(analyzedRows)) return crops

  const W = warpedCanvas.width
  const H = warpedCanvas.height
  const sx = Math.max(0, Math.floor(0.64 * W))
  const sw = Math.max(1, W - sx)
  const targetMaxW = 260

  for (const row of analyzedRows) {
    const sy = Math.max(0, Math.floor(row.rowRect.y * H))
    const sh = Math.max(1, Math.min(H - sy, Math.ceil(row.rowRect.h * H)))
    const scale = Math.min(1, targetMaxW / sw)
    const dw = Math.max(1, Math.round(sw * scale))
    const dh = Math.max(1, Math.round(sh * scale))

    const tmp = document.createElement("canvas")
    tmp.width = dw
    tmp.height = dh
    const tctx = tmp.getContext("2d")
    tctx.fillStyle = "#fff"
    tctx.fillRect(0, 0, dw, dh)
    tctx.drawImage(warpedCanvas, sx, sy, sw, sh, 0, 0, dw, dh)
    crops[row.memberId] = tmp.toDataURL("image/jpeg", 0.78)
  }

  return crops
}

/**
 * Analyze a warped 2-column Treasurer Meeting Collection Sheet
 * (collection-sheet.js: 25 rows x 2 half-tables = 50 entries/page).
 * Columns per half-table: # (11%) | Member ID (21%) | Membership (34%) | Fine/Due (34%).
 */
export function analyzeTreasurerSheet({
  warpedCanvas,
  startRowNumber = 1,
  headerRatio = DEFAULT_HEADER_FOOTER.treasurer.headerRatio,
  footerRatio = DEFAULT_HEADER_FOOTER.treasurer.footerRatio,
  sensitivity = 5,
}) {
  if (!warpedCanvas) return []

  const W = warpedCanvas.width
  const H = warpedCanvas.height
  const imgData = warpedCanvas.getContext("2d").getImageData(0, 0, W, H).data

  const s = clamp(Number(sensitivity) || 5, 1, 10)
  const factor = 1.65 - (s - 1) * 0.12
  const darkDelta = Math.round(44 - (s - 5) * 2.5)
  const presentRatio = 0.016 * factor
  const uncertainRatio = 0.007 * factor

  const bodyTop = H * clamp(headerRatio, 0.01, 0.15)
  const bodyBottom = H * clamp(footerRatio, 0.80, 0.995)
  const bodyH = Math.max(10, bodyBottom - bodyTop)
  const rowH = bodyH / TREASURER_ROWS_PER_COL

  // Two side-by-side half-tables with ~4mm gap (2.18% of 183mm inner width)
  const halfW = W * 0.4891
  const halfStarts = [0, W * 0.5109]

  const rows = []
  for (let side = 0; side < 2; side++) {
    const xStart = halfStarts[side]
    for (let r = 0; r < TREASURER_ROWS_PER_COL; r++) {
      const rowNumber = Number(startRowNumber) + side * TREASURER_ROWS_PER_COL + r
      const rowTop = bodyTop + r * rowH

      const rowRect = {
        x: xStart / W,
        y: rowTop / H,
        w: halfW / W,
        h: rowH / H,
      }

      const idSamplePx = {
        x: xStart + halfW * 0.13,
        y: rowTop + rowH * 0.18,
        w: halfW * 0.17,
        h: rowH * 0.64,
      }
      const memSamplePx = {
        x: xStart + halfW * 0.34,
        y: rowTop + rowH * 0.18,
        w: halfW * 0.30,
        h: rowH * 0.64,
      }
      const fineSamplePx = {
        x: xStart + halfW * 0.68,
        y: rowTop + rowH * 0.18,
        w: halfW * 0.30,
        h: rowH * 0.64,
      }

      const { inkRatio: idInk } = measureCellInk(imgData, W, H, idSamplePx, darkDelta)
      const { inkRatio: memInk } = measureCellInk(imgData, W, H, memSamplePx, darkDelta)
      const { inkRatio: fineInk } = measureCellInk(imgData, W, H, fineSamplePx, darkDelta)
      const maxInkRatio = Math.max(idInk, memInk, fineInk)

      let status = "empty"
      if (maxInkRatio >= presentRatio) status = "filled"
      else if (maxInkRatio >= uncertainRatio) status = "uncertain"

      const normRect = (px) => ({
        x: px.x / W,
        y: px.y / H,
        w: px.w / W,
        h: px.h / H,
      })

      rows.push({
        rowNumber,
        side,
        row: r,
        rowRect,
        idSampleRect: normRect(idSamplePx),
        memSampleRect: normRect(memSamplePx),
        fineSampleRect: normRect(fineSamplePx),
        maxInkRatio,
        status,
      })
    }
  }

  return rows
}

/**
 * Render warped Treasurer 2-column sheet with interactive filled/empty row overlays.
 */
export function drawTreasurerOmrOverlay(
  displayCanvas,
  warpedCanvas,
  analyzedRows,
  filledSet
) {
  const W = warpedCanvas.width
  const H = warpedCanvas.height
  displayCanvas.width = W
  displayCanvas.height = H
  const ctx = displayCanvas.getContext("2d")
  ctx.drawImage(warpedCanvas, 0, 0)

  ctx.lineWidth = Math.max(1.5, W / 540)

  for (const row of analyzedRows || []) {
    const isFilled = filledSet?.has?.(row.rowNumber)
    const isUncertain = row.status === "uncertain"
    const rx = row.rowRect.x * W
    const ry = row.rowRect.y * H
    const rw = row.rowRect.w * W
    const rh = row.rowRect.h * H

    if (isFilled) {
      ctx.fillStyle = "rgba(22, 163, 74, 0.24)"
      ctx.strokeStyle = "#15803d"
      ctx.setLineDash([])
      ctx.fillRect(rx, ry, rw, rh)
      ctx.strokeRect(rx, ry, rw, rh)
    } else if (isUncertain) {
      ctx.fillStyle = "rgba(234, 88, 12, 0.22)"
      ctx.strokeStyle = "#c2410c"
      ctx.setLineDash([4, 3])
      ctx.fillRect(rx, ry, rw, rh)
      ctx.strokeRect(rx, ry, rw, rh)
    } else {
      ctx.strokeStyle = "rgba(100, 116, 139, 0.28)"
      ctx.setLineDash([3, 3])
      ctx.strokeRect(rx, ry, rw, rh)
    }
  }
  ctx.setLineDash([])
}

/**
 * Hit-test normalized coordinates (0..1) on the Treasurer sheet overlay canvas.
 */
export function hitTestTreasurerRow(analyzedRows, normX, normY) {
  for (const row of analyzedRows || []) {
    const r = row.rowRect
    if (normX >= r.x && normX <= r.x + r.w && normY >= r.y && normY <= r.y + r.h) {
      return row
    }
  }
  return null
}

/**
 * Crop filled rows from the warped Treasurer sheet as JPEG thumbnails
 * (max width 360px) for fast visual data entry / verification.
 */
export function extractTreasurerRowCrops(warpedCanvas, analyzedRows, filledSet) {
  const crops = {}
  if (!warpedCanvas || !Array.isArray(analyzedRows)) return crops

  const W = warpedCanvas.width
  const H = warpedCanvas.height
  const targetMaxW = 360

  for (const row of analyzedRows) {
    if (!filledSet?.has?.(row.rowNumber)) continue
    const sx = Math.max(0, Math.floor(row.rowRect.x * W))
    const sy = Math.max(0, Math.floor(row.rowRect.y * H))
    const sw = Math.max(1, Math.min(W - sx, Math.ceil(row.rowRect.w * W)))
    const sh = Math.max(1, Math.min(H - sy, Math.ceil(row.rowRect.h * H)))
    const scale = Math.min(1, targetMaxW / sw)
    const dw = Math.max(1, Math.round(sw * scale))
    const dh = Math.max(1, Math.round(sh * scale))

    const tmp = document.createElement("canvas")
    tmp.width = dw
    tmp.height = dh
    const tctx = tmp.getContext("2d")
    tctx.fillStyle = "#fff"
    tctx.fillRect(0, 0, dw, dh)
    tctx.drawImage(warpedCanvas, sx, sy, sw, sh, 0, 0, dw, dh)
    crops[row.rowNumber] = tmp.toDataURL("image/jpeg", 0.82)
  }

  return crops
}
