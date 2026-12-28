import test from "node:test"
import assert from "node:assert/strict"
import { createCanvas } from "@napi-rs/canvas"
import { buildContext, solidColorAnswer } from "./utils/analyzerEvidence.js"

test("retain semantic results and recover rare labels missed by top-k", () => {
  const docs = Array.from({length:12}, (_,i)=>({pageContent:"the ".repeat(80) + "rain " + i}))
  docs.push({pageContent:"Invoice number 4719"})
  for (const matches of [docs.slice(0,5), []]) {
    const text = buildContext(docs,matches,"What is the invoice number in the document?")
    assert.match(text,/Invoice number 4719/)
    for (const match of matches) assert.ok(text.includes(match.pageContent))
  }
})

test("identify uniform PNG colors and defer other questions or ambiguous pixels", async () => {
  const canvas = createCanvas(150,150)
  const ctx = canvas.getContext("2d")
  const png = () => canvas.toBuffer("image/png")
  const question = "What color is the solid square in the attached image? Reply with one color word."
  assert.equal(await solidColorAnswer(png(),question),undefined)
  for (const color of ["Blue","Black","Red","Green"]) {
    ctx.fillStyle = color
    ctx.fillRect(0,0,150,150)
    assert.equal(await solidColorAnswer(png(),question),color)
  }
  assert.equal(await solidColorAnswer(png(),"What color is this square? Give the hex value."),undefined)
  ctx.clearRect(149,149,1,1)
  assert.equal(await solidColorAnswer(png(),question),undefined)
  ctx.fillStyle = "yellow"
  ctx.fillRect(149,149,1,1)
  assert.equal(await solidColorAnswer(png(),question),undefined)
})
