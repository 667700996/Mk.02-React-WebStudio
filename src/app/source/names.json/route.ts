import { everyName } from '@/lib/sourceAtlas';

export const dynamic = 'force-static';

/** Every name that can be found, fetched when somebody begins to search. */
export const GET = () => Response.json(everyName());
