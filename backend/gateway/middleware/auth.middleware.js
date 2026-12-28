import cache from "../../services/auth/config/cache.js"

const protect=async (req,res,next) => {
    try {
        const sessionId=req.cookies?.session
        if(!/^[a-f0-9-]{36}$/.test(sessionId)){
            return res.status(400).json({message:"unauthorized"})
        }
        const session=await cache.get(`session-${sessionId}`)

        if(!session){
            return res.status(400).json({message:"session expired"})
        }
        req.user=JSON.parse(session)
        req.headers["x-user-id"]=req.user.userId
        next()

    } catch (error) {
        return res.status(500).json({message:`protect error ${error}`})
    }
}

export default protect