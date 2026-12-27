/** Opens the graph file away from the main thread, so that search and saved trees answer while a new server is still starting. */
import { parentPort, workerData } from 'node:worker_threads'
import { Graph } from './graph.ts'
const f = Graph.open(workerData as string).fields()
parentPort!.postMessage(f, [...new Set(Object.values(f).flatMap(v => (ArrayBuffer.isView(v) ? [v.buffer as ArrayBuffer] : [])))])
