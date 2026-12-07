import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import elastic from '../elasticsearch/client.server';
import findSuggestions from './findSuggestions.server';
import { maxMore } from './suggestionTypes';

// Longer than any name; a longer text is no name that is being typed
const maxLength = 200;

// What can be opened: a concept of the thesaurus, an event category or an event type
const openId = /^(thesaurus:[0-9a-f-]{36}|category:[a-z]+|[A-Za-z]+)$/;

const SuggestRequestSchema = z.object({
  text: z.string().max(maxLength),
  field: z.string().max(maxLength).optional(),
  open: z.object({ field: z.string().max(maxLength), id: z.string().regex(openId) }).optional(),
  more: z.int().min(0).max(maxMore).optional(),
});

const suggest = createServerFn({ method: 'POST' })
  .validator(SuggestRequestSchema)
  .handler(({ data }) => findSuggestions(elastic, data));

export default suggest;
