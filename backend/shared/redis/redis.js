import Redis from "ioredis"

const redis = process.env.CACHE_BACKEND === "mongo"
    ? (await import("../../services/auth/config/cache.js")).default
    : new Redis(process.env.REDIS_URL)

redis.on?.("connect",()=>{
    console.log("redis connected")
})

export default redis