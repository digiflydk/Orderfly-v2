import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';

export const ai = genkit({
  plugins: [googleAI()],
  // The alias follows Google's current Flash model, so a retired version never silently stops the translations.
  model: 'googleai/gemini-flash-latest',
});
