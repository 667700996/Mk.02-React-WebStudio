import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import SectionHead from '@/components/SectionHead';
import ShaderLab from '@/components/trace/ShaderLab';
import { canonical } from '@/lib/deployment';
import { reveal } from '@/lib/reveal';

export const metadata: Metadata = {
  title: 'Debug a shader',
  description: 'Paste a fragment shader and ask any pixel how it came by its colour: every line with its value, any line as a picture of its own, for each sharp edge the line that makes it. Pull at the picture, and the numbers in the code follow. Zoom in past the 32 bits of a GPU.',
  alternates: canonical('/shader'),
};

const parts = [
  {
    title: 'Read, not guessed',
    body: 'This site’s own compiler reads your shader: loops, matrices, macros, parameters that are handed back. It runs in your browser, so what you paste goes nowhere.',
    href: '/source/shader-fragment',
    link: 'Read the front end',
  },
  {
    title: 'One pixel, in full',
    body: 'An interpreter runs the shader again for the pixel you chose and keeps every number, with what it was computed from. Your GPU’s own number for that pixel stands beside it.',
    href: '/source/shader-interpret',
    link: 'Read the interpreter',
  },
  {
    title: 'One line, everywhere',
    body: 'Select a number and one call is put into your shader, which notes that line in passing. Your GPU then draws the line instead of the colour, for as many rounds of a loop as you like.',
    href: '/source/trace-overhear',
    link: 'Read the listening',
  },
  {
    title: 'One edge, on trial',
    body: 'Where the colour leaps, the page halves the way between two pixels until 32 bits can no longer tell its ends apart. Then it turns one decision of your shader round after the other. The one without which there is no edge gives it its number.',
    href: '/source/trace-edges',
    link: 'Read the trial',
  },
  {
    title: 'One hand, one number',
    body: 'Take hold of an edge and pull. Every number in your shader is turned a little, to see which of them move it. Then the best one follows your hand: the page writes the shortest value that keeps the edge within half a pixel of it.',
    href: '/source/trace-handles',
    link: 'Read the pull',
  },
  {
    title: 'Two floats for one',
    body: 'No GPU of the web has longer numbers than 32 bits. So your shader is written anew, with a pair of them wherever it says float: the second holds what the first leaves over. Then the picture goes on for a million times closer, and beside it you see where 32 bits have long given up.',
    href: '/source/shader-pairs',
    link: 'Read the arithmetic',
  },
] as const;

export default function ShaderPage() {
  return (
    <>
      <header className="container trace-hero">
        <h1 className="t-h2">Debug a shader.</h1>
        <p className="t-body">
          A GPU shows the colour of a pixel and never says how it came about. Paste a fragment shader, or change this
          one, and choose a pixel: here is every line with the number it had there. Select one, and the picture turns
          into that line. Choose “Edges”, and each sharp edge gets the number of the line that makes it. Choose “Drag”, pull at the picture, and the code changes to match. Choose “Zoom” and go on
          where a GPU runs out of digits.{' '}
          <Link href="/trace" prefetch={false}>This site’s own shaders</Link> are taken apart in the same way.
        </p>
      </header>
      <section className="container" aria-label="Shader debugger">
        <ShaderLab />
      </section>

      <section className="section container" aria-labelledby="shader-takes">
        <div className="grid">
          <SectionHead index="01" label="What it takes" aside="GLSL ES 3.00" />
          <div className="shader-takes">
            <h2 id="shader-takes" className="t-h2">Bring your own.</h2>
            <p className="t-body">
              Either form will do: a <code>main</code> with an <code>out vec4</code>, or the <code>mainImage</code> that Shadertoy
              uses. The page gives it <code>u_resolution</code>, <code>u_time</code>, <code>u_pointer</code> and <code>u_frame</code>, or{' '}
              <code>iResolution</code>, <code>iTime</code>, <code>iMouse</code> and <code>iFrame</code>. Places are in pixels.
            </p>
            <p className="t-body">
              Every loop has to be a <code>for</code> that says how often it runs at most. Not read are textures, arrays, structs, variables
              that all functions share, assignments inside an expression, <code>discard</code>, <code>while</code> and derivatives such as{' '}
              <code>dFdx</code>. The page then names the line and the reason.
            </p>
          </div>
        </div>
      </section>

      <section className="section container" aria-labelledby="shader-how">
        <div className="grid">
          <SectionHead index="02" label="How it works" aside="No shader tool, no library" />
          <h2 id="shader-how" className="visually-hidden">How it works</h2>
          <ol className="grid colophon__principles trace-how">
            {parts.map(({ title, body, href, link }, index) => (
              <li key={href} {...reveal(index)}>
                <span className="t-meta">{String(index + 1).padStart(2, '0')}</span>
                <h3 className="t-h3">{title}</h3>
                <p className="t-body">{body}</p>
                <Link href={href} className="text-link">
                  {link} <Icon name="arrow-right" />
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
