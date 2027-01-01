import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn("GEMINI_API_KEY not set — /api/generate will fail until you provide it.");
}
const genAI = new GoogleGenerativeAI(apiKey || "missing");
const model = genAI.getGenerativeModel({ model: "gemini-3.5-flash-lite" });

/**
 * options: { tone: "friendly|formal|bold", sentiment: "positive|neutral|negative", length: "short|medium|long" }
 */
export async function generateText(prompt, options = {}) {
  if (!apiKey) {
    const error = new Error('Content generation is not configured. Add GEMINI_API_KEY to the server environment and restart the API.');
    error.code = 'AI_NOT_CONFIGURED';
    throw error;
  }

  const {
    type = 'marketing content',
    tone = 'friendly',
    sentiment = 'positive',
    length = 'medium',
    platform = '',
    audience = '',
    goal = '',
    keywords = [],
    cta = '',
    variationIndex = 1,
    variationCount = 1
  } = options;
  const formatByType = {
    blog: 'Use a compelling title, a clear opening, skimmable section headings, and a useful conclusion.',
    caption: 'Lead with a natural hook, keep the copy native to the selected platform, and use emojis or hashtags sparingly.',
    ad: 'Write concise, benefit-led copy with a distinct headline and call to action. Do not invent statistics, guarantees, or product claims.',
    email: 'Include a concise subject line, optional preheader, readable body, and a clear call to action.'
  };
  const brandContext = options.brandProfile
    ? `\nBrand: ${options.brandProfile.name}.\nBrand description: ${options.brandProfile.description || 'Not specified'}.\nBrand voice: ${options.brandProfile.voice || 'Not specified'}.\nTarget audience: ${options.brandProfile.audience || audience || 'Not specified'}.\nPreferred vocabulary: ${options.brandProfile.vocabulary.join(', ') || 'Not specified'}.`
    : '';

  const system = `You are an expert marketing copywriter. Create a ${type}.
  - Structure: ${formatByType[type] || 'Use a clear, useful structure appropriate to the content.'}
  - Tone: ${tone}.
  - Sentiment: ${sentiment}.
  - Length target: ${length}.
  - Platform: ${platform || 'Not specified'}.
  - Target audience: ${audience || 'Not specified'}.
  - Campaign goal: ${goal || 'Not specified'}.
  - Include these keywords naturally: ${keywords.join(', ') || 'None specified'}.
  - Call to action: ${cta || 'Use an appropriate call to action if it fits'}.
  - Variation ${variationIndex} of ${variationCount}: choose a distinct opening and creative angle from the other requested variations.
  - Do not make up factual product details that were not supplied in the brief.
  - Keep it original, useful, brand-safe, and ready to edit. Return only the finished content.`;

  const res = await model.generateContent([system + brandContext, `User brief:\n${prompt}`]);
  return res.response.text();
}

export async function assistText({ action, text, targetLanguage = '', tone = 'friendly' }) {
  if (!apiKey) {
    const error = new Error('Writing assistance is not configured. Add GEMINI_API_KEY and restart the API.');
    error.code = 'AI_NOT_CONFIGURED';
    throw error;
  }
  const instructions = {
    improve: 'Improve clarity, flow, grammar, and impact while preserving the original meaning and facts.',
    expand: 'Expand with useful detail and structure without inventing facts or changing the meaning.',
    shorten: 'Make this more concise while preserving the key message and facts.',
    rewrite: `Rewrite this in a ${tone} tone while preserving the key message and facts.`,
    translate: `Translate this naturally into ${targetLanguage || 'English'}, preserving meaning and formatting.`
  };
  const response = await model.generateContent([
    'You are a careful writing editor. Return only the edited text; do not add commentary.',
    `${instructions[action]}\n\nText:\n${text}`
  ]);
  return response.response.text();
}

export async function generateCampaignJson({ product, audience, goal, platforms, startDate }) {
  if (!apiKey) {
    const error = new Error('Campaign planning is not configured. Add GEMINI_API_KEY and restart the API.');
    error.code = 'AI_NOT_CONFIGURED';
    throw error;
  }
  const response = await model.generateContent({
    contents: [{
      role: 'user',
      parts: [{
        text: `Create a practical 30-day marketing campaign calendar as strict JSON. Do not wrap it in markdown.
The JSON must be an object with a "title" string and a "days" array containing exactly 30 objects.
Each day object must have: day (integer 1-30), date (YYYY-MM-DD), platform (one of the supplied platforms), type (one of blog, caption, ad, email), pillar (short string), idea (short actionable concept), copy (a usable first draft, 1-3 sentences).
Never invent factual product claims. Vary content formats and themes and avoid repeating ideas.
Product: ${product}
Audience: ${audience}
Goal: ${goal}
Platforms: ${platforms.join(', ')}
Start date: ${startDate}`
      }]
    }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.7 }
  });
  return response.response.text();
}
