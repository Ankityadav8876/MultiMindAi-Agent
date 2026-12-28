import Conversation from "../models/coversation.model.js"
import Message from "../models/message.model.js"

export const createConversation=async (req,res) => {
  try {
    const userId=req.headers["x-user-id"]

    const conversation=await Conversation.create({
        userId:userId
    })

    return res.status(200).json(conversation)
  } catch (error) {
     return res.status(500).json({message:`create conversation error ${error}`})
  }
}

export const getConversations=async (req,res) => {
  try {
    const userId=req.headers["x-user-id"]

    const conversations=await Conversation.find({
        userId:userId
    }).sort({updatedAt:-1})

    return res.status(200).json(conversations)
  } catch (error) {
     return res.status(500).json({message:`get conversation error ${error}`})
  }
}

export const updateConversation=async (req,res) => {
  try {
    const {id,title}=req.body
    if (typeof id !== "string" || !/^[a-f0-9]{24}$/.test(id)) return res.sendStatus(400)
    const conversation=await Conversation.findOneAndUpdate({_id:id,userId:req.headers["x-user-id"]},{
        title
    }, {returnDocument:"after"})
    if (!conversation) return res.sendStatus(404)

    return res.status(200).json(conversation)
  } catch (error) {
     return res.status(500).json({message:`update conversation error ${error}`})
  }
}

export const saveMessage=async (req,res) => {
    try {
        const {conversationId,role,content,images,artifacts}=req.body
        const message=await Message.create({
            conversationId,
            content,
            role,
            images,
            artifacts
        })
        return res.status(200).json(message)
    } catch (error) {
        return res.status(500).json({message:`save message error ${error}`})
    }
}

export const getMessages=async (req,res) => {
    try {
        
        const messages=await Message.find({
            conversationId:req.params.conversationId
        }).sort({createdAt:1,_id:1})
        return res.status(200).json(messages)
    } catch (error) {
        return res.status(500).json({message:`get messages error ${error}`})
    }
}


