import fs from "node:fs/promises"
import { channel } from "node:diagnostics_channel"
import {PDFParse} from "pdf-parse"
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters"
import { vectorStore } from "../config/vectorDb.js"
import { getModel } from "../config/llmModels.js"
import { HumanMessage, SystemMessage } from "@langchain/core/messages"
import { checkAgentLimit } from "../config/agentLimit.js"
import { buildContext } from "../utils/analyzerEvidence.js"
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
          context = buildContext(docs, matches, state.prompt)
          channel("cortex.pdf.retrieval").publish({source:"qdrant", chunks:docs.length, matches:matches.length})
        } catch (error) {
          console.warn("PDF keyword fallback", error.cause?.code || error.status || error.name)
          channel("cortex.pdf.retrieval").publish({source:"keyword", chunks:docs.length, matches:0})
          context = buildContext(docs, [], state.prompt)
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

- Follow the requested answer format. For digits-only answers, return plain digits without Markdown.
`),

new HumanMessage(`
    Context:${context}
     Question:${state.prompt}
    `)
       ]

      const response=await llm.invoke(messages, { temperature: 0 })

      return {
        ...state,
        aiResponse:response.content
      }
}
