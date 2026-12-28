import { unlink } from "node:fs/promises"
import Conversation from "../../chat/models/coversation.model.js"
import axios from "axios"
import { graph } from "../graph/graph.js"
import { addMessage } from "../config/memory.js"
import { costs } from "../../../shared/credits.js"
import { router } from "../graph/router.js"
import { deductCredits } from "../utils/deductCredits.js"


export const agent=async (req,res,next) => {
    try {
        const {prompt,conversationId,agent}=req.body
        const file=req.file

        const userId=req.headers["x-user-id"]
        if (!/^[a-f0-9]{24}$/.test(conversationId) || !await Conversation.exists({_id:conversationId,userId})) return res.sendStatus(404)
        if (typeof prompt !== "string" || !prompt.trim()) return res.status(400).json({message:"Enter a prompt."})
        if (agent && agent !== "auto" && !Object.hasOwn(costs,agent)) return res.sendStatus(400)
        if (req.user?.credits === 0) return res.status(402).json({message:"Not enough credits. Please check your balance."})
        const selected = (await router({prompt,agent,file})).agent
        const route = (file && ["pdfRag","imageAnalyzer"].includes(selected)) || Object.hasOwn(costs,selected) ? selected : "chat"
        const billAs = route === "pdfRag" ? "pdf" : route === "imageAnalyzer" ? "vision" : route
        if (req.user?.credits < costs[billAs]) return res.status(402).json({message:"Not enough credits. This action requires " + costs[billAs] + " credits."})
        const result = await graph.invoke({prompt, conversationId, agent:route, userId, file})
        if (!result.aiResponse?.trim()) throw new Error("Empty agent response")
        const {credits} = await deductCredits(userId,billAs)
        await axios.post(`${process.env.CHAT_SERVICE}/save-message`,{
            conversationId,role:"user",content:prompt
        })


       await addMessage(conversationId,"user",prompt)
        await addMessage(conversationId,"assistant",result.aiResponse)
        await axios.post(`${process.env.CHAT_SERVICE}/save-message`,{
            conversationId,role:"assistant",content:result?.aiResponse,images:result?.images,artifacts:result?.artifacts
        })
        return res.status(200).json({
            credits, answer:result?.aiResponse,
            images:result?.images,
            artifacts:result?.artifacts
        })

    } catch (error) {
       if (error.status === 429 && error.data?.retryAfter) return next(error)
       if (error.response?.data?.message === "Not enough credits.") return res.status(402).json({message:"Not enough credits."})
       const status = error.status || error.response?.status
       console.error("Agent request failed", error.name, status, error.code)
       return res.status(502).json({message:status === 429 ? "Provider quota reached. Please retry later." : "The agent could not complete this request. Check provider availability and try again."})
    } finally {
       if (req.file) await unlink(req.file.path).catch(() => {})
    }
}