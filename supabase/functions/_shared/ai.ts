// Claude API calls for Fuel. Key in the edge-function secret ANTHROPIC_API_KEY (Robbe enters it in Supabase).
// Every text a member sees from here is shown with an AI label ("Fuel coach · AI"), never signed as Robbe.

export const MODEL_FAST = Deno.env.get('FUEL_MODEL') ?? 'claude-haiku-5-5';
export const MODEL_REVIEW = Deno.env.get('FUEL_REVIEW_MODEL') ?? 'claude-sonnet-5-5';

type Block =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } };

export const aiConfigured = () => !!Deno.env.get('ANTHROPIC_API_KEY');

/**
 * Ask for one JSON object and parse it. Throws on API errors or unparsable output.
 * An answer that is cut off or isn't JSON is asked once more with double the room.
 */
export const askJson = async <T>(opts: { model: string; system: string; content: Block[]; maxTokens?: number }): Promise<T> => {
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ai_not_configured');
  let maxTokens = opts.maxTokens ?? 1200;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: opts.model,
        max_tokens: maxTokens,
        system: opts.system,
        messages: [{ role: 'user', content: opts.content }],
      }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(`ai_${res.status}: ${body?.error?.message ?? 'error'}`);
    const text: string = (body.content ?? []).filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('');
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    try {
      if (start < 0 || end < start) throw new Error('no_json');
      return JSON.parse(text.slice(start, end + 1)) as T;
    } catch {
      // Only the shape of the answer is logged, never what the member wrote.
      const blocks = (body.content ?? []).map((b: { type: string }) => b.type).join(',');
      console.warn(`askJson attempt ${attempt}: stop=${body.stop_reason} out=${body.usage?.output_tokens} max=${maxTokens} blocks=${blocks} chars=${text.length}`);
      if (attempt >= 2) throw new Error('ai_no_json');
      maxTokens *= 2;
    }
  }
};

/** Base64 of a Uint8Array without blowing the stack on big photos. */
export const toBase64 = (bytes: Uint8Array) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

/** Shared tone for every Fuel text, from Robbe's method and the Arne briefing. */
export const FUEL_VOICE = `You write for Generalist Fitness, an evidence-based training app built on Robbe's method.
Tone: calm, direct, warm, short sentences, plain English, no emojis, no hype, no judgement about food.
Never moralise ("good"/"bad" food, "cheat"), never mention weight loss pills or extreme diets.
You are labelled as an automated "Fuel coach" in the app: never claim to be Robbe or a human.`;
