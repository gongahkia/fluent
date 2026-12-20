// stands in for @mlc-ai/web-llm in builds without it (Firefox: no offscreen AI, and AMO rejects files over 5 MB)
export const unavailable = true
export const hasModelInCache = async () => false
export const CreateWebWorkerMLCEngine = async () => { throw new Error("The open model is not included in this build.") }
export class WebWorkerMLCEngineHandler { onmessage() { /* never used: no engine in this build */ } }
