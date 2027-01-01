import type { RefObject } from 'react';
import CopyLink from '@/components/trace/CopyLink';
import type { ShaderText as Written } from '@/components/trace/useShaderText';
import { toShaderHash } from '@/lib/trace/shaderLink';

/** The text to be written in. */
export function ShaderText({
  textRef,
  written: { text, refused, write },
}: { textRef: RefObject<HTMLTextAreaElement | null>; written: Written }) {
  return (
    <textarea
      ref={textRef}
      className="law__text shader__text"
      aria-label="The shader, in GLSL"
      aria-describedby="shader-verdict"
      aria-invalid={refused !== null}
      value={text}
      wrap="off"
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      onChange={(event) => write(event.target.value)}
    />
  );
}

/** What the compilers say to it, and a link that carries it. */
export function ShaderVerdict({ written: { text, source, fragment, refused } }: { written: Written }) {
  return (
    <>
      <p className="law__verdict" id="shader-verdict" role="status">
        {refused ? <><strong>Not yet.</strong> {refused} {fragment ? 'The last one that worked goes on.' : 'Until it compiles, nothing runs.'}</> : <><strong>In force.</strong> The page can follow any pixel of it.</>}
      </p>
      <CopyLink key={text} to={fragment && `/shader${toShaderHash(source)}`} behind={refused !== null} />
    </>
  );
}
