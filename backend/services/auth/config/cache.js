import mongoose from "mongoose"

const Entry = mongoose.model("CacheEntry", new mongoose.Schema({
  _id: String, value: mongoose.Schema.Types.Mixed,
  expiresAt: { type: Date, expires: 0 }
}))

// Check expiry on reads too, since MongoDB removes expired documents asynchronously.
export default {
  async get(_id) {
    return (await Entry.findOne({ _id, expiresAt: { $gt: new Date() } }))?.value
  },
  set(_id, value, mode, seconds = 86400) {
    return Entry.updateOne({ _id }, { value, expiresAt: new Date(Date.now() + seconds * 1000) }, { upsert: true })
  },
  del(_id) { return Entry.deleteOne({ _id }) },
  async incrementWindow(_id) {
    const active = { $gt: ["$expiresAt", "$$NOW"] }
    const entry = await Entry.collection.findOneAndUpdate({ _id }, [{ $set: {
      value: { $cond: [active, { $add: ["$value", 1] }, 1] },
      expiresAt: { $cond: [active, "$expiresAt", { $add: ["$$NOW", 60000] }] }
    }}], { upsert: true, returnDocument: "after", includeResultMetadata: false })
    return { count: entry.value, ttl: Math.max(1, Math.ceil((entry.expiresAt - Date.now()) / 1000)) }
  }
}
