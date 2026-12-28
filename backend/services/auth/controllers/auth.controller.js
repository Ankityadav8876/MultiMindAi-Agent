import { costs } from "../../../shared/credits.js"
import { getAuth } from "firebase-admin/auth"
import { app } from "../config/firebase.js"
import User from "../models/user.model.js"
import cache from "../config/cache.js"

export const login = async (req, res) => {
    try {
        const { token } = req.body
        const decoded = await getAuth(app).verifyIdToken(token)
        let user = await User.findOne({
            firebaseUid: decoded.uid
        })

        if (!user) {
            user = await User.create({
                firebaseUid: decoded.uid,
                name: decoded.name,
                email: decoded.email,
                avatar: decoded.picture
            })
        }

        const sessionId = crypto.randomUUID()
        await cache.set(`user-session-${user?._id}`, sessionId, 7 * 24 * 60 * 60)
        await cache.set(`session-${sessionId}`, JSON.stringify({
            userId: user._id,
            name: user.name,
            email: user.email,
            avatar: user.avatar,
            plan: user.plan,
            credits: user.credits,
            totalCredits: user.totalCredits,
            planExpiresAt: user.planExpiresAt
        }), 7 * 24 * 60 * 60)




        res.cookie("session", sessionId, {
            httpOnly: true,
            secure: true,
            sameSite: "lax",
            maxAge: 7 * 24 * 60 * 60 * 1000
        })

        return res.status(200).json({userId:user.id, name:user.name, email:user.email, avatar:user.avatar, plan:user.plan, credits:user.credits, totalCredits:user.totalCredits, planExpiresAt:user.planExpiresAt})

    } catch (error) {
        return res.status(error.code?.startsWith("auth/") ? 401 : 500).json({message:"Unable to sign in."})
    }
}


export const logOut = async (req, res) => {
    try {
        const sessionId = req.cookies?.session
        await cache.del(`session-${sessionId}`)

        res.clearCookie("session")
        return res.status(200).json({ message: "logout successfully" })
    } catch (error) {
        return res.status(500).json({ message: `logout error ${error}` })
    }
}


export const updateUserPayment = async (req, res) => {
    try {
        const { plan, credits, userId, orderId } = req.body
        if (!orderId || typeof orderId !== "string" || !Number.isSafeInteger(credits) || credits <= 0) return res.sendStatus(400)
        // Grant credits once, even after a timeout between the two services.
        const user = await User.findOneAndUpdate(
            { _id:userId, creditedOrders:{$ne:orderId} },
            { $addToSet:{creditedOrders:orderId}, $inc:{credits,totalCredits:credits},
              $set:{plan, planExpiresAt:new Date(Date.now()+30*86400000)} },
            { returnDocument:"after" }
        ) ?? await User.findById(userId)
        if (!user) return res.sendStatus(404)

        const sessionId = await cache.get(`user-session-${user?._id}`)
        if (sessionId && await cache.get("session-"+sessionId)) await cache.set(`session-${sessionId}`, JSON.stringify({
            userId: user._id,
            name: user.name,
            email: user.email,
            avatar: user.avatar,
            plan: user.plan,
            credits: user.credits,
            totalCredits: user.totalCredits,
            planExpiresAt: user.planExpiresAt
        }), 7 * 24 * 60 * 60)

        return res.status(200).json({ success: true })

    } catch (error) {
        return res.status(500).json({ message: `update user payment error ${error}` })
    }
}


export const deductCredits = async (req, res) => {
    try {
        const { userId, agent } = req.body
        
        if (!Object.hasOwn(costs,agent)) return res.sendStatus(400)
        const amount = costs[agent]
        const user = await User.findOneAndUpdate(
            {_id:userId, credits:{$gte:amount}},
            {$inc:{credits:-amount}}, {returnDocument:'after'})
        if (!user) return res.status(400).json({message:"Not enough credits."})

       const sessionId = await cache.get(`user-session-${user?._id}`)
        if (sessionId && await cache.get("session-"+sessionId)) await cache.set(`session-${sessionId}`, JSON.stringify({
            userId: user._id,
            name: user.name,
            email: user.email,
            avatar: user.avatar,
            plan: user.plan,
            credits: user.credits,
            totalCredits: user.totalCredits,
            planExpiresAt: user.planExpiresAt
        }), 7 * 24 * 60 * 60)

        return res.status(200).json({ success: true ,credits:user.credits})
    } catch (error) {
 return res.status(500).json({ message: `deduct credits error ${error}` })
    }
}