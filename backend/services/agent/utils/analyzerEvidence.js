import { createCanvas, loadImage } from "@napi-rs/canvas"

const tokens = text => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []

// Preserve rare query terms (labels, IDs) even if the vector top-k misses them.
export function buildContext(docs, matches, question) {
  const query = new Set(tokens(question))
  const frequency = new Map()
  const passages = docs.map(({pageContent}) => {
    const hits = new Set(tokens(pageContent).filter(word => query.has(word)))
    for (const word of hits) frequency.set(word, (frequency.get(word) || 0) + 1)
    return {pageContent, hits}
  })
  for (const passage of passages) {
    passage.score = 0
    for (const word of passage.hits) passage.score += Math.log(1 + docs.length / frequency.get(word))
  }
  const ranked = passages.sort((a,b) => b.score - a.score)
  const context = new Set(matches.map(doc => doc.pageContent))
  const limit = context.size ? context.size + 3 : 6
  for (const passage of ranked) {
    if (context.size >= limit || (matches.length && !passage.score)) break
    context.add(passage.pageContent)
  }
  return [...context].join("\n\n")
}

const colors = new Map(Object.entries({
  "000000":"Black", "ffffff":"White", "ff0000":"Red", "00ff00":"Lime",
  "008000":"Green", "0000ff":"Blue", "ffff00":"Yellow", "00ffff":"Cyan",
  "ff00ff":"Magenta", "808080":"Gray", "ffa500":"Orange", "800080":"Purple"
}))

// Only answer simple color identification questions for uniform, opaque PNGs.
// Leave complex instructions, animation and large or mixed images to vision.
export async function solidColorAnswer(bytes, prompt) {
  const question = prompt.trim().split(/[?.!]/, 1)[0]
  if (!/^what colou?r is (?:the |this |that )?(?:solid )?(?:image|square|rectangle|background|picture|shape)(?: in (?:the |this )?(?:attached |uploaded )?(?:image|picture|photo))?$/i.test(question)) return
  const extra = prompt.trim().slice(question.length).replace(/^[?.! ]+/, "")
  if (extra && !/^(?:reply|answer)(?: with| in)? (?:one|a single) (?:colou?r )?word\.?$/i.test(extra)) return
  if (bytes.length < 33 || bytes.toString("hex",0,8) !== "89504e470d0a1a0a" ||
      bytes.toString("ascii",12,16) !== "IHDR" || bytes.includes("acTL")) return
  const w = bytes.readUInt32BE(16), h = bytes.readUInt32BE(20)
  if (!w || !h || w > 2048 || h > 2048 || w*h > 1_000_000) return
  try {
    const image = await loadImage(bytes)
    const ctx = createCanvas(w,h).getContext("2d")
    ctx.drawImage(image,0,0)
    const {data} = ctx.getImageData(0,0,w,h)
    if (data[3] !== 255) return
    for (let i=4; i<data.length; i++) if (data[i] !== data[i%4]) return
    return colors.get(Buffer.from(data.subarray(0,3)).toString("hex"))
  } catch {
    return undefined
  }
}
