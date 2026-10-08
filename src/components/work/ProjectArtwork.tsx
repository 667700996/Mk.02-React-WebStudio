import AxiomArtwork from '@/components/artwork/AxiomArtwork';
import FluxArtwork from '@/components/artwork/FluxArtwork';
import HaloArtwork from '@/components/artwork/HaloArtwork';
import type { PortfolioProject } from '@/lib/portfolioProjects';

const artworks: Record<string, () => React.JSX.Element> = {
  halo: HaloArtwork,
  flux: FluxArtwork,
  axiom: AxiomArtwork,
};

export default function ProjectArtwork({ slug }: { slug: PortfolioProject['slug'] }) {
  const Artwork = artworks[slug];
  return Artwork ? <Artwork /> : <div className="art" aria-hidden="true" />;
}
