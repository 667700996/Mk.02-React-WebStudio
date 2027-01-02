import { pieceOf, trials } from '@/lib/sourceAtlas';

export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => trials().files.map((path) => ({ path: path.split('/') }));

/** A test that is run on a page fetches the files that it needs here. */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return Response.json(pieceOf((await params).path.join('/')));
}
