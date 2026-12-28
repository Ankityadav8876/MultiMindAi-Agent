import mongoose from "mongoose"

export default function connectDb(uri = process.env.MONGODB_URI) {
  return mongoose.connect(uri)
}
