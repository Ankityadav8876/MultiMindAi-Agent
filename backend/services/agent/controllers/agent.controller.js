import { unlink } from "node:fs/promises"
import Conversation from "../../chat/models/coversation.model.js"
import axios from "axios"
import { graph } from "../graph/graph.js"
import { addMessage } from "../config/memory.js"
import redis from "../../../shared/redis/redis.js"


export const agent=async (req,res,next) => {
    try {
        const {prompt,conversationId,agent}=req.body
        const file=req.file

        const userId=req.headers["x-user-id"]
        if (!/^[a-f0-9]{24}$/.test(conversationId) || !await Conversation.exists({_id:conversationId,userId})) return res.sendStatus(404)
        await axios.post(`${process.env.CHAT_SERVICE}/save-message`,{
            conversationId,role:"user",content:prompt
        })
        const result=await graph.invoke({
            prompt,conversationId,agent,userId,file
        })

       await addMessage(conversationId,"user",prompt)
        await addMessage(conversationId,"assistant",result.aiResponse)
        await axios.post(`${process.env.CHAT_SERVICE}/save-message`,{
            conversationId,role:"assistant",content:result?.aiResponse,images:result?.images,artifacts:result?.artifacts
        })
        return res.status(200).json({
            answer:result?.aiResponse,
            images:result?.images,
            artifacts:result?.artifacts
        })

    } catch (error) {
       next(error)
    } finally {
       if (req.file) await unlink(req.file.path).catch(() => {})
    }
}