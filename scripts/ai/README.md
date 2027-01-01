# The AI: how it is built, and how its model is chosen

The app asks `api/ai-chat.js`, `api/sermon.js` and `api/translate.js`. All three use `api/_lib/ai/`:

- `client.js`: two free services, Cloudflare Workers AI and Groq. When one fails, or has no free answers left, the other one is asked. A model that is gone is replaced by one of the same family, and the log of Vercel says so.
- `scripture.js`: finds the passages a question is about in the Bible of the app, and sends them along.
- `answer.js`: removes the signs of Markdown, and puts marks of quotation only around words that really stand in our Bible.
- `route.js`: only the app may ask, and not too often.
- `../prompts.js`: what the models are told, in both languages.

Keys are only in Vercel (`.env.local.template` has their names). `/api/health` says whether they are good and whether the models are still there. It asks no question, so it costs nothing.

## Another model

The order is in `DEFAULT_MODELS` in `client.js`. The variable `AI_MODELS` in Vercel changes it without a new version of the app, for example `groq:openai/gpt-oss-120b, cloudflare:@cf/google/gemma-4-26b-a4b-it`. Never take a model that Cloudflare lists as needing a paid plan.

## Compare models

`quality-questions.json` has 15 questions in each language. Only a test address of Vercel lets a question choose its model (`TO_COMPARE` in `route.js`).

    node scripts/ai/run-quality.mjs https://<test address> <folder>          all questions, about 6 minutes, because Groq allows few words in a minute
    node scripts/ai/run-quality.mjs https://<test address> <folder> --few    3 questions in each language, about a minute

The folder gets `answers.html`, with the answers side by side. Do this after every change of a model or of `prompts.js`, and let the owner read the page.
