import { allModules, findModule, namesOnPage } from '@/lib/sourceAtlas';

export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => allModules().map(({ slug }) => ({ slug }));

/** What there is to say about the names on a page, fetched when the first one is pointed at. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  return Response.json(namesOnPage(findModule((await params).slug)!));
}
