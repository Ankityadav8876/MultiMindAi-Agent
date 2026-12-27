import mongoose from "mongoose"
import { randomUUID } from "node:crypto"

const Download = mongoose.model("Download", new mongoose.Schema({
  _id: String, filename: String, contentType: String, data: Buffer,
  expiresAt: { type: Date, expires: 0 }
}))

export async function saveDownload(filename, data, contentType, seconds) {
  if (!data?.byteLength || data.byteLength > 15 * 1024 ** 2)
    throw new Error("Generated file must be between 1 byte and 15 MiB")
  const _id = randomUUID()
  await Download.create({ _id, filename, data, contentType,
    expiresAt: new Date(Date.now() + seconds * 1000) })
  return "/api/files/" + _id
}

export async function getDownload(req, res) {
  const file = await Download.findOne({ _id: req.params.id, expiresAt: { $gt: new Date() } })
  if (!file) return res.sendStatus(404)
  res.set("Cache-Control", "private, no-store")
  if (!file.contentType.startsWith("image/")) res.attachment(file.filename)
  res.type(file.contentType).send(Buffer.from(file.data))
}
