import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Rule-based vague word check
const VAGUE_WORDS = ["modern","simple","quickly","asap","soon","nice",
  "good","clean","professional","attractive","fast","easy","beautiful","cheap",
  "cinematic","catchy","stylish","best","high quality"];

function findVagueWords(text) {
  const lower = text.toLowerCase();
  return VAGUE_WORDS.filter(w => new RegExp(`\\b${w}\\b`).test(lower));
}

const SYSTEM_PROMPT = `You analyse a client's project request.
Never guess. Never invent details. Reply with ONLY valid JSON, no extra text:
{
 "points": [
  {"label":"Confirmed|Unclear|Missing",
   "topic":"short name",
   "phrase":"exact words copied from the request (empty for Missing)",
   "explanation":"one sentence in very simple English"}
 ],
 "questions": ["one simple question per Unclear or Missing point"],
 "deliverables": ["only items, features, dates, responsibilities the client actually stated"]
}
Rules: Confirmed means the client clearly stated it, and "phrase" must be copied exactly.
Unclear means vague wording (modern, quickly, cinematic). Missing means not mentioned at all.
The request can be for any kind of work: website, logo, video editing, content writing.
Decide what is missing based on the type of work.
For video editing, check video length, who provides the footage, style, music, number of revisions, deadline and budget.
For a website, check pages, content, deadline, budget and what 'done' means.`;

app.post("/api/generate", async (req, res) => {
  try {
    const request = (req.body.request || "").trim();
    if (!request) return res.status(400).json({ error: "Request text is empty." });
    if (request.length > 2000) return res.status(400).json({ error: "Max 2000 characters." });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: request,
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: "application/json",
      },
    });

    const clean = response.text.replace(/```json|```/g, "").trim();
    const data = JSON.parse(clean);

    // "AI never guesses" check: a Confirmed point must quote words
    // that really exist in the request, otherwise downgrade it.
    data.points = (data.points || []).map(p => {
      if (p.label === "Confirmed" &&
          !request.toLowerCase().includes((p.phrase || "").toLowerCase())) {
        return { ...p, label: "Unclear" };
      }
      return p;
    });

    data.vagueWords = findVagueWords(request);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not generate the brief. Try again." });
  }
});

// Serve the built website (used when deployed online)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.join(__dirname, "../frontend/dist")));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));