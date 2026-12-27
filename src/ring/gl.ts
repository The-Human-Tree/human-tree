import type { Shape } from './load.ts'
/** Birth year to distance from the middle, like the rings of a trunk. Recent centuries hold most of the people, so they get most of the room. */
const STOPS: [number, number][] = [[-3000, 0.03], [0, 0.1], [1000, 0.25], [1500, 0.43], [1700, 0.6], [1800, 0.73], [1900, 0.9], [2000, 1], [2030, 1.02]]
export const radius = (y: number) => { if (y <= STOPS[0][0]) return STOPS[0][1]; for (let i = 1; i < STOPS.length; i++) if (y <= STOPS[i][0]) { const [a, p] = STOPS[i - 1], [b, q] = STOPS[i]; return p + ((y - a) / (b - a)) * (q - p) } return 1.02 }
export const yearAt = (r: number) => { for (let i = 1; i < STOPS.length; i++) if (r <= STOPS[i][1]) { const [a, p] = STOPS[i - 1], [b, q] = STOPS[i]; return a + ((r - p) / (q - p)) * (b - a) } return 2030 }
export const turn = (a: number, b: number) => { let d = b - a; while (d > 0.5) d -= 1; while (d < -0.5) d += 1; return d }

const VS = `attribute vec3 p; uniform vec2 c, view; uniform float R, rot, size, dpr, wave; varying float f, y; void main(){ y=p.y; float a=(p.x+rot)*6.2831853, w=exp(-pow((p.y-wave)*11.,2.)); vec2 q=c+R*p.y*vec2(cos(a),sin(a)); gl_Position=vec4(q/view*2.-1.,0,1); gl_Position.y*=-1.; f=p.z+w*.7; gl_PointSize=dpr*size*(1.+p.z*2.6+w*1.1); }`
// Old wood in the middle, new leaves at the rim.
const HUE = `vec3 hue(float y){ return y<.5 ? mix(vec3(.055,.25,.16),vec3(.09,.38,.22),y*2.) : mix(vec3(.09,.38,.22),vec3(.36,.67,.2),(y-.5)*2.); }`
const FP = `precision mediump float; varying float f, y; uniform float dim, upto; ${HUE} void main(){ if(y>upto) discard; float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.32,d)*min(1.,dim+f*(.4+dim)); gl_FragColor=vec4(hue(y)*a,a); }`
const FL = `precision mediump float; varying float f, y; uniform float dim, upto; ${HUE} void main(){ if(y>upto) discard; float a=min(1.,dim*f); gl_FragColor=vec4(hue(y)*a,a); }`
export type Frame = { x: number; y: number; R: number; rot: number; w: number; h: number; zoom: number; dim: number; upto: number; wave: number }
export function painter(cv: HTMLCanvasElement, s: Shape) {
  const g = cv.getContext('webgl', { premultipliedAlpha: true, antialias: true }); if (!g) return null
  const pts = new Float32Array(s.n * 3), SEG = 5, seg: number[] = []
  for (let i = 0; i < s.n; i++) {
    const a = s.angle[i], y = radius(s.est[i]), j = s.up[i]; pts.set([a, y, Math.min(1, Math.max(0, (s.fame[i] - 30) / 200))], i * 3)
    if (s.far[i] - s.far[j] === 1) { const y2 = radius(s.est[j]), d = turn(a, s.angle[j]), k = Math.abs(d) > 0.12 ? 0.25 : 1; for (let e = 0; e < SEG; e++) seg.push(a + (d * e) / SEG, y + ((y2 - y) * e) / SEG, k, a + (d * (e + 1)) / SEG, y + ((y2 - y) * (e + 1)) / SEG, k) }
  }
  const sh = (t: number, c: string) => { const o = g.createShader(t)!; g.shaderSource(o, c); g.compileShader(o); return o }
  const make = (f: string, d: Float32Array) => { const p = g.createProgram()!, b = g.createBuffer(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, f)); g.linkProgram(p); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW); return { p, b, count: d.length / 3, u: Object.fromEntries(['c', 'view', 'R', 'rot', 'size', 'dpr', 'wave', 'dim', 'upto'].map(k => [k, g.getUniformLocation(p, k)])) } }
  const dots = make(FP, pts), lines = make(FL, new Float32Array(seg)); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
  return (f: Frame) => {
    g.viewport(0, 0, cv.width, cv.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT)
    for (const [m, mode, size, dim] of [[lines, g.LINES, 1, 0.42 * f.dim], [dots, g.POINTS, 1.4 * f.zoom ** 0.55, 0.7 * f.dim]] as const) {
      g.useProgram(m.p); g.bindBuffer(g.ARRAY_BUFFER, m.b); const at = g.getAttribLocation(m.p, 'p'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 3, g.FLOAT, false, 0, 0)
      g.uniform2f(m.u.c, f.x, f.y); g.uniform2f(m.u.view, f.w, f.h); for (const [k, v] of [['R', f.R], ['rot', f.rot], ['size', size], ['dpr', devicePixelRatio], ['wave', f.wave], ['dim', dim], ['upto', f.upto]] as const) g.uniform1f(m.u[k], v); g.drawArrays(mode, 0, m.count)
    }
  }
}
