import axios from "axios"
import { PLANS } from "../config/Plans.js"
import razorpay from "../config/razorpay.js"
import Payment from "../models/payment.model.js"
import crypto from "crypto"
export const createOrder = async (req, res) => {
    try {
        const { plan } = req.body
        const userId = req.headers["x-user-id"]
        const selectedPlan = PLANS[plan]

        if (typeof plan !== "string" || !Object.hasOwn(PLANS, plan) || !selectedPlan.amount) {
            return res.status(404).json({ message: "plan not found" })
        }

        const order = await razorpay.orders.create({
            amount: selectedPlan.amount * 100,
            currency: "INR",
            receipt: `receipt-${Date.now()}`
        })

        await Payment.create({
            userId,
            orderId: order.id,
            amount: selectedPlan.amount,
            credits: selectedPlan.credits,
            plan: selectedPlan.id,
            currency: order.currency,
            status: "created"
        })

        return res.status(200).json({ order, plan: selectedPlan })



    } catch (error) {
        return res.status(500).json({ message: `create order error ${error}` })
    }
}


export async function verifyPayment(req, res) {
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {}
    if (![orderId, paymentId, signature].every(v => typeof v === "string" && v.length)) return res.sendStatus(400)
    const payment = await Payment.findOne({orderId, userId:req.headers["x-user-id"]})
    if (!payment) return res.sendStatus(404)
    const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(payment.orderId + "|" + paymentId).digest("hex")
    if (expected !== signature) return res.status(400).json({message:"Payment verification failed"})
    if (payment.status === "paid") return payment.paymentId === paymentId ? res.json({message:"Payment Verified"}) : res.sendStatus(409)
    try {
        const receipt = await razorpay.payments.fetch(paymentId)
        if (receipt.order_id !== orderId || receipt.status !== "captured" || receipt.currency !== payment.currency || Number(receipt.amount) !== payment.amount * 100) {
            return res.status(409).json({message:"Payment capture not confirmed"})
        }
        await axios.post(process.env.AUTH_SERVICE + "/update-plan", {
            orderId, userId:payment.userId, plan:payment.plan, credits:payment.credits
        })
        await Payment.updateOne({_id:payment._id}, {$set:{status:"paid",paymentId}})
        return res.json({message:"Payment Verified"})
    } catch {
        return res.status(502).json({message:"Could not verify payment. Retry verification for this order."})
    }
}
