import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import elastic from '../elasticsearch/client.server';
import findSuggestions from './findSuggestions.server';

// Longer than any name; a longer text is no name that is being typed
const maxLength = 200;

const SuggestRequestSchema = z.object({
  text: z.string().max(maxLength),
  field: z.string().max(maxLength).optional(),
  open: z.object({ field: z.string().max(maxLength), id: z.string().max(maxLength) }).optional(),
});

const suggest = createServerFn({ method: 'POST' })
  .validator(SuggestRequestSchema)
  .handler(({ data }) => findSuggestions(elastic, data));

export default suggest;
