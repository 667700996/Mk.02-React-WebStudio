const words = (text: string): ReadonlySet<string> => new Set(text.split(' '));

/** WGSL's keywords and its reserved words. */
export const RESERVED_WGSL = words(
  'alias break case const const_assert continue continuing default diagnostic discard else enable false fn for if let loop override requires return struct switch true var while ' +
  'NULL Self abstract active alignas alignof as asm asm_fragment async attribute auto await become binding_array cast catch class co_await co_return co_yield coherent column_major ' +
  'common compile compile_fragment concept const_cast consteval constexpr constinit crate debugger decltype delete demote demote_to_helper do dynamic_cast enum explicit export ' +
  'extends extern external fallthrough filter final finally friend from fxgroup get goto groupshared highp impl implements import inline instanceof interface layout lowp macro ' +
  'macro_rules match mediump meta mod module move mut mutable namespace new nil noexcept noinline nointerpolation non_coherent noncoherent noperspective null nullptr of operator ' +
  'package packoffset pass patch pixelfragment precise precision premerge priv protected pub public readonly ref regardless register reinterpret_cast require resource restrict self ' +
  'set shared sizeof smooth snorm static static_assert static_cast std subroutine super target template this thread_local throw trait try type typedef typeid typename typeof union ' +
  'unless unorm unsafe unsized use using varying virtual volatile wgsl where with writeonly yield',
);

/** GLSL ES 3.00's. */
export const RESERVED_GLSL = words(
  'attribute const uniform buffer shared coherent volatile restrict readonly writeonly resource atomic_uint layout centroid flat smooth noperspective patch sample break continue do for ' +
  'while switch case default if else subroutine in out inout true false invariant precise discard return struct lowp mediump highp precision common partition active asm class union enum ' +
  'typedef template this inline noinline public static extern external interface long short double half fixed unsigned superp input output hvec2 hvec3 hvec4 fvec2 fvec3 fvec4 filter ' +
  'sizeof cast namespace using goto isampler2D sampler2D usampler2D samplerCube sampler3D image2D',
);

/** Words a shader may not use as names, in one language or the other: keywords, reserved words, and built-in functions. */
export const RESERVED: ReadonlySet<string> = new Set([...RESERVED_WGSL, ...RESERVED_GLSL, ...words(
  // Types.
  'bool float int uint void f16 f32 i32 u32 vec2 vec3 vec4 bvec2 bvec3 bvec4 ivec2 ivec3 ivec4 uvec2 uvec3 uvec4 mat2 mat3 mat4 mat2x2 mat3x3 mat4x4 vec2f vec3f vec4f vec2i vec3i vec4i ' +
  'vec2u vec3u vec4u vec2h vec3h vec4h array atomic ptr sampler texture_2d ' +
  // Built-in functions. GLSL will not have them declared again; in WGSL a variable of the name would hide one.
  'abs acos acosh all any asin asinh atan atan2 atanh bitcast ceil clamp cos cosh countOneBits cross degrees determinant distance dot dFdx dFdy dpdx dpdy equal exp exp2 ' +
  'faceForward faceforward floor fma fract frexp fwidth greaterThan greaterThanEqual inverse inverseSqrt inversesqrt isinf isnan ldexp length lessThan lessThanEqual log log2 matrixCompMult max ' +
  'min mix modf normalize not notEqual outerProduct pow quantizeToF16 radians reflect refract round roundEven saturate select sign sin sinh smoothstep sqrt step tan tanh texelFetch texture ' +
  'textureLoad textureLod textureSample textureSize transpose trunc main',
)]);
