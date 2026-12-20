// minimal fetch-backed XMLHttpRequest for service workers; covers only what kuromoji's dictionary loader uses
export function installXhrShim(target = globalThis) {
  if (typeof target.XMLHttpRequest === "function") return false // Firefox background pages have the real one
  target.XMLHttpRequest = class FetchXhr {
    responseType = ""
    status = 0
    statusText = ""
    response = null
    onload = null
    onerror = null
    open(method, url) {
      this.method = method
      this.url = url
    }
    send() {
      fetch(this.url, { method: this.method })
        .then(async (res) => {
          this.status = res.status
          this.statusText = res.statusText
          this.response = this.responseType === "arraybuffer" ? await res.arrayBuffer() : await res.text()
          this.onload?.call(this)
        })
        .catch((err) => this.onerror?.call(this, err))
    }
  }
  return true
}
