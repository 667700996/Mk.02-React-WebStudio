import type { Piece } from '@/mirror/trial/trial';
import { trials } from '@/lib/sourceAtlas';
import { readSource } from '@/lib/sourceFiles';

export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => trials().files.map((path) => ({ path: path.split('/') }));

/** A file as it was written, with what the names of other modules in it mean. A test that is run on a page fetches what it needs here. */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/');
  return Response.json({ text: readSource(path), needs: trials().meaningsIn(path) } satisfies Piece);
}
