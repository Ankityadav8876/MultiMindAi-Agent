import { checkAgentLimit } from "../config/agentLimit.js"
import { searchTool } from "../config/tavily.js"
export const searchAgent = async (state) => {

        await checkAgentLimit(state.userId, "search")
        const results = await searchTool.invoke({
            query: state.prompt
        })

        if (!results?.results?.length) throw new Error("No search results")
        return {
            ...state,
            searchResults: results.results.map(({title,url,content})=>({title,url,content:content?.slice(0,1500)})),
            images: (results.images || []).map(img=>img.url || img).filter(img=>typeof img === "string")
        }
}
