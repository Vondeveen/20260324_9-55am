import { groqCall, parseJSON, truncate, MODELS } from './groq.js'

/**
 * @param {string} apiKey
 * @param {string} pleadingsRaw
 * @param {string} defenceRaw
 * @param {string} docsRaw
 * @param {(step: string, model: string) => void} onProgress
 * @returns {Promise<{ result: import('../types/index.js').AnalysisResult, matterContext: string }>}
 */
export async function runAnalysisPipeline(apiKey, pleadingsRaw, defenceRaw, docsRaw, onProgress) {

  // Step 1: Summarise large doc collection using fast 8b model
  let docsSummary = docsRaw || '(not provided)'
  if (docsRaw && docsRaw.length > 6000) {
    onProgress('Step 1/2 — Summarising document collection…', MODELS.FAST)
    const snippet = docsRaw.slice(0, 20000)
    try {
      docsSummary = await groqCall(apiKey, {
        model: MODELS.FAST,
        maxTokens: 700,
        temperature: 0.1,
        messages: [{
          role: 'user',
          content: `You are a legal analyst. Summarise the following documents in 400 words max. Focus on legally relevant facts, dates, people, and evidence that could support or undermine a claim or defence. Be specific.\n\nDOCUMENTS:\n${snippet}\n\nRespond with ONLY the summary, no preamble.`,
        }],
      })
    } catch {
      docsSummary = truncate(docsRaw, 4000, 'Document collection')
    }
  }

  // Step 2: Main analysis using powerful 70b model
  const pleadings = truncate(pleadingsRaw, 8000, 'Pleadings')
  const defence   = truncate(defenceRaw,   8000, 'Defence')
  const docs      = truncate(docsSummary,  4000, 'Document collection')
  const matterContext = `PLEADINGS:\n${pleadings}\n\nDEFENCE:\n${defence}\n\nDOCUMENT COLLECTION SUMMARY:\n${docs}`

  onProgress('Step 2/2 — Extracting facts and building matrix…', MODELS.ANALYSIS)

  const prompt = `You are a senior litigation analyst. Analyse these legal materials and return structured JSON only — no markdown, no preamble.

${matterContext}

Return ONLY valid JSON in this exact shape:
{
  "briefing": "3–4 sentence executive summary of the matter and key battlegrounds",
  "facts": [
    {
      "id": 1,
      "fact": "Precise factual statement",
      "pleadedBy": "Plaintiff",
      "status": "Disputed",
      "source": "SOC ¶3",
      "evidence": [{ "type": "supporting", "description": "Description" }],
      "notes": "Analytical note",
      "date": "YYYY-MM-DD or null"
    }
  ],
  "missingFacts": [{ "gap": "Description", "significance": "Why it matters" }],
  "defensibility": "Detailed per-party assessment: strengths, weaknesses, risks",
  "plaintiffScore": {
    "overall": 65, "factualStrength": 70, "evidenceQuality": 60, "legalExposure": 65,
    "strengths": ["strength 1"], "weaknesses": ["weakness 1"]
  },
  "defendantScore": {
    "overall": 55, "factualStrength": 50, "evidenceQuality": 55, "legalExposure": 60,
    "strengths": ["strength 1"], "weaknesses": ["weakness 1"]
  },
  "precedentGaps": [{ "issue": "Legal issue", "note": "Why it is a research priority" }],
  "timeline": [
    { "date": "YYYY-MM-DD", "label": "Event label", "party": "Neutral", "significance": "high", "factId": 1 }
  ]
}

Extract 8–16 facts. Timeline 6–12 events. Be legally rigorous.`

  const raw = await groqCall(apiKey, {
    model: MODELS.ANALYSIS,
    maxTokens: 4096,
    temperature: 0.15,
    messages: [{ role: 'user', content: prompt }],
  })

  const parsed = parseJSON(raw)

  const defaultScore = { overall: 50, factualStrength: 50, evidenceQuality: 50, legalExposure: 50, strengths: [], weaknesses: [] }

  const result = {
    briefing:       parsed.briefing       ?? '',
    facts:          parsed.facts          ?? [],
    missingFacts:   parsed.missingFacts   ?? [],
    defensibility:  parsed.defensibility  ?? '',
    precedentGaps:  parsed.precedentGaps  ?? [],
    timeline:       parsed.timeline       ?? [],
    plaintiffScore: parsed.plaintiffScore ?? defaultScore,
    defendantScore: parsed.defendantScore ?? defaultScore,
  }

  return { result, matterContext }
}

/**
 * @param {string} apiKey
 * @param {string} fact
 * @param {string} context
 * @param {(step: string, model: string) => void} onProgress
 * @returns {Promise<string[]>}
 */
export async function generateCrossExam(apiKey, fact, context, onProgress) {
  onProgress('Generating cross-examination questions…', MODELS.ANALYSIS)
  const raw = await groqCall(apiKey, {
    model: MODELS.ANALYSIS,
    maxTokens: 600,
    temperature: 0.3,
    messages: [{
      role: 'user',
      content: `You are a senior trial advocate. Generate 5 sharp cross-examination questions for the opposing witness on this fact:\n\nFACT: ${fact}\n\nCASE CONTEXT:\n${context}\n\nReturn ONLY a JSON array of 5 question strings. No preamble.`,
    }],
  })
  return parseJSON(raw)
}

/**
 * @param {string} apiKey
 * @param {string} type
 * @param {string} context
 * @param {(step: string, model: string) => void} onProgress
 * @returns {Promise<string>}
 */
export async function generateDraftLetter(apiKey, type, context, onProgress) {
  onProgress(`Drafting ${type}…`, MODELS.ANALYSIS)
  return groqCall(apiKey, {
    model: MODELS.ANALYSIS,
    maxTokens: 900,
    temperature: 0.3,
    messages: [{
      role: 'user',
      content: `You are a senior litigation solicitor. Draft a professional ${type} based on this matter:\n\n${context}\n\nUse [PARTY NAME], [DATE], [ADDRESS] placeholders where needed. Return only the letter text.`,
    }],
  })
}

/**
 * @param {string} apiKey
 * @param {string} context
 * @param {(step: string, model: string) => void} onProgress
 */
export async function generatePrecedentGaps(apiKey, context, onProgress) {
  onProgress('Identifying precedent gaps…', MODELS.CHAT)
  const raw = await groqCall(apiKey, {
    model: MODELS.CHAT,
    maxTokens: 500,
    temperature: 0.2,
    messages: [{
      role: 'user',
      content: `Review this legal matter and identify 3–5 novel legal issues with limited precedent. Return ONLY a JSON array: [{"issue":"...","note":"..."}]. No preamble.\n\nCONTEXT:\n${context}`,
    }],
  })
  return parseJSON(raw)
}
