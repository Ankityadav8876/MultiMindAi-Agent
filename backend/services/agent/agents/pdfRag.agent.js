import fs from "node:fs/promises"
import { channel } from "node:diagnostics_channel"
import {PDFParse} from "pdf-parse"
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters"
import { vectorStore } from "../config/vectorDb.js"
import { getModel } from "../config/llmModels.js"
import { HumanMessage, SystemMessage } from "@langchain/core/messages"
import { checkAgentLimit } from "../config/agentLimit.js"
export const pdfRag=async (state)=>{

    await checkAgentLimit(state.userId,"pdf")
      const buffer=await fs.readFile(state.file.path)
      const pdf=new PDFParse({
        data:buffer
      })

      const result=await pdf.getText().finally(()=>pdf.destroy())
      const text=result.text

      if (!text.trim()) throw new Error("PDF has no readable text")
      let context = text
      if (text.length > 12000) {
        const splitter = new RecursiveCharacterTextSplitter({chunkSize:1000, chunkOverlap:200})
        const docs = await splitter.createDocuments([text])
        const collection = "pdf-" + crypto.randomUUID()
        let store
        try {
          store = await vectorStore(docs, collection)
          const matches = await store.similaritySearch(state.prompt,5)
          if (!matches.length) throw new Error("Empty Qdrant result")
          context = matches.map(d=>d.pageContent).join("\n\n")
          channel("cortex.pdf.retrieval").publish({source:"qdrant", chunks:docs.length, matches:matches.length})
        } catch (error) {
          console.warn("PDF keyword fallback", error.cause?.code || error.status || error.name)
          channel("cortex.pdf.retrieval").publish({source:"keyword", chunks:docs.length, matches:0})
          const terms = new Set(state.prompt.toLowerCase().match(/\p{L}{3,}|\d+/gu) || [])
          const rank = d => d.pageContent.toLowerCase().split(/\W+/).filter(t => terms.has(t)).length
          context = docs.map(d=>({d,score:rank(d)})).sort((a,b)=>b.score-a.score).slice(0,6).map(x=>x.d.pageContent).join("\n\n")
        } finally {
          if (store) await store.client.deleteCollection(collection).catch(()=>{})
        }
      }
      const llm=await getModel("pdf-rag")

       const messages=[
        new SystemMessage(`You are CortexAI PDF Assistant.

Rules:

- Answer ONLY from the uploaded PDF.

- Never make up information.

- If the answer is not present in the PDF, reply:

"I couldn't find this information in the uploaded PDF."

- Use Markdown formatting.
`),

new HumanMessage(`
    Context:${context}
     Question:${state.prompt}
    `)
       ]

      const response=await llm.invoke(messages)

      return {
        ...state,
        aiResponse:response.content
      }
}
