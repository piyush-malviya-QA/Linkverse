package expo.modules.browserfetch

import android.util.Log
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import org.chromium.net.CronetEngine
import org.chromium.net.CronetException
import org.chromium.net.UrlRequest
import org.chromium.net.UrlResponseInfo
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

private const val TAG = "BrowserFetch"
private const val DEFAULT_TIMEOUT_MS = 10_000L
private const val DEFAULT_MAX_BYTES = 256 * 1024  // 256 KB
private const val READ_BUFFER_BYTES = 16 * 1024   // 16 KB per read

class BrowserFetchOptions : Record {
  @Field var url: String = ""
  @Field var method: String? = null
  @Field var headers: Map<String, String>? = null
  @Field var timeoutMs: Double? = null
  @Field var maxBytes: Double? = null
  @Field var stopMarker: String? = null
  @Field var followRedirects: Boolean? = null
}

class BrowserFetchModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BrowserFetch")

    AsyncFunction("fetch") { opts: BrowserFetchOptions, promise: Promise ->
      try {
        execute(opts, promise)
      } catch (t: Throwable) {
        if (BuildConfig.DEBUG) Log.e(TAG, "fetch threw synchronously", t)
        promise.reject("BROWSER_FETCH_ERROR", t.message ?: "unknown", t)
      }
    }

    AsyncFunction("preConnect") { url: String ->
      if (url.isEmpty()) return@AsyncFunction
      try {
        val cb = NoOpCallback()
        val req = engine.newUrlRequestBuilder(url, cb, executor)
          .setHttpMethod("HEAD")
          .build()
        req.start()
        // Cancel after 5 s — pre-connect is best-effort
        timeoutScheduler.schedule({ req.cancel() }, 5, java.util.concurrent.TimeUnit.SECONDS)
      } catch (_: Throwable) {
        // Pre-connect is best-effort — never throw to JS
      }
    }
  }

  // Cronet engine is expensive to build and intended to be reused across
  // requests. Lazy + @Volatile gives us a single instance per process.
  private val engine: CronetEngine by lazy {
    val ctx = appContext.reactContext
      ?: throw IllegalStateException("BrowserFetch: no react context to build CronetEngine")
    CronetEngine.Builder(ctx)
      .enableHttp2(true)
      .enableQuic(true)
      .enableBrotli(true)
      .setUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36")
      .addQuicHint("youtube.com", 443, 443)
      .addQuicHint("youtu.be", 443, 443)
      .addQuicHint("twitter.com", 443, 443)
      .addQuicHint("x.com", 443, 443)
      .addQuicHint("instagram.com", 443, 443)
      .addQuicHint("tiktok.com", 443, 443)
      .addQuicHint("vm.tiktok.com", 443, 443)
      .addQuicHint("open.spotify.com", 443, 443)
      .addQuicHint("vimeo.com", 443, 443)
      .addQuicHint("reddit.com", 443, 443)
      .addQuicHint("medium.com", 443, 443)
      .addQuicHint("github.com", 443, 443)
      .addQuicHint("substack.com", 443, 443)
      .addQuicHint("notion.so", 443, 443)
      .addQuicHint("twitch.tv", 443, 443)
      .addQuicHint("dailymotion.com", 443, 443)
      .build()
  }

  private val executor = Executors.newCachedThreadPool()
  private val timeoutScheduler: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor()

  private fun execute(opts: BrowserFetchOptions, promise: Promise) {
    val url = opts.url
    if (url.isEmpty()) {
      promise.reject("BROWSER_FETCH_ERROR", "url is required", null)
      return
    }

    val method = (opts.method ?: "GET").uppercase()
    val headers = opts.headers ?: emptyMap()
    val timeoutMs = opts.timeoutMs?.toLong() ?: DEFAULT_TIMEOUT_MS
    val maxBytes = opts.maxBytes?.toInt() ?: DEFAULT_MAX_BYTES
    val stopMarker = opts.stopMarker
    val followRedirects = opts.followRedirects ?: true

    val resolved = AtomicBoolean(false)
    val callback = StreamingCallback(
      promise = promise,
      maxBytes = maxBytes,
      stopMarker = stopMarker,
      followRedirects = followRedirects,
      resolved = resolved,
    )

    val builder = engine.newUrlRequestBuilder(url, callback, executor)
      .setHttpMethod(method)
    for ((k, v) in headers) builder.addHeader(k, v)
    val request = builder.build()
    callback.request = request

    val timeoutFuture = timeoutScheduler.schedule({
      if (resolved.compareAndSet(false, true)) {
        Log.w(TAG, "request timeout after ${timeoutMs}ms")
        request.cancel()
        promise.reject("BROWSER_FETCH_TIMEOUT", "request timed out after ${timeoutMs}ms", null)
      }
    }, timeoutMs, TimeUnit.MILLISECONDS)
    callback.timeoutFuture = timeoutFuture

    request.start()
  }

  private class StreamingCallback(
    val promise: Promise,
    val maxBytes: Int,
    val stopMarker: String?,
    val followRedirects: Boolean,
    val resolved: AtomicBoolean,
  ) : UrlRequest.Callback() {
    var request: UrlRequest? = null
    var timeoutFuture: java.util.concurrent.ScheduledFuture<*>? = null
    private val buffer = ByteArrayOutputStream()
    private val aborted = AtomicBoolean(false)

    override fun onRedirectReceived(
      request: UrlRequest,
      info: UrlResponseInfo,
      newLocationUrl: String,
    ) {
      if (isUnsafeRedirect(newLocationUrl)) {
        if (resolved.compareAndSet(false, true)) {
          timeoutFuture?.cancel(false)
          promise.reject("BROWSER_FETCH_UNSAFE_URL", "redirect target is unsafe", null)
        }
        request.cancel()
        return
      }
      if (followRedirects) request.followRedirect() else request.cancel()
    }

    override fun onResponseStarted(request: UrlRequest, info: UrlResponseInfo) {
      request.read(ByteBuffer.allocateDirect(READ_BUFFER_BYTES))
    }

    override fun onReadCompleted(
      request: UrlRequest,
      info: UrlResponseInfo,
      byteBuffer: ByteBuffer,
    ) {
      byteBuffer.flip()
      val len = byteBuffer.remaining()
      val bytes = ByteArray(len)
      byteBuffer.get(bytes)
      buffer.write(bytes)

      if (stopMarker != null) {
        // Cheap-ish: only scan the latest window (marker + new chunk) instead
        // of the whole buffer. The marker is typically </head> (~7 bytes), so
        // we only need to look at the last (chunk + marker.length) bytes.
        val all = buffer.toByteArray()
        val scanStart = (all.size - len - stopMarker.length).coerceAtLeast(0)
        val tail = String(all, scanStart, all.size - scanStart, Charsets.UTF_8)
        if (tail.contains(stopMarker)) {
          aborted.set(true)
          finish(info)
          request.cancel()
          return
        }
      }

      if (buffer.size() >= maxBytes) {
        aborted.set(true)
        finish(info)
        request.cancel()
        return
      }

      byteBuffer.clear()
      request.read(byteBuffer)
    }

    override fun onSucceeded(request: UrlRequest, info: UrlResponseInfo) {
      finish(info)
    }

    override fun onFailed(request: UrlRequest, info: UrlResponseInfo?, error: CronetException) {
      if (!resolved.compareAndSet(false, true)) return
      timeoutFuture?.cancel(false)
      if (BuildConfig.DEBUG) Log.w(TAG, "request failed: ${error.message}")
      promise.reject("BROWSER_FETCH_FAILED", error.message ?: "request failed", error)
    }

    override fun onCanceled(request: UrlRequest, info: UrlResponseInfo?) {
      // If we aborted intentionally via stopMarker/maxBytes, finish() already
      // resolved. Otherwise (timeout, explicit cancel), the timeout path handled it.
      if (aborted.get()) return
      if (resolved.compareAndSet(false, true)) {
        timeoutFuture?.cancel(false)
        promise.reject("BROWSER_FETCH_CANCELED", "request canceled", null)
      }
    }

    private fun finish(info: UrlResponseInfo) {
      if (!resolved.compareAndSet(false, true)) return
      timeoutFuture?.cancel(false)

      val body = buffer.toString(Charsets.UTF_8)
      val headersMap = mutableMapOf<String, String>()
      for ((k, vs) in info.allHeaders) {
        if (vs.isNotEmpty()) headersMap[k] = vs.joinToString(", ")
      }

      val result = mapOf(
        "status" to info.httpStatusCode,
        "finalUrl" to info.url,
        "headers" to headersMap,
        "body" to body,
        "negotiatedProtocol" to (info.negotiatedProtocol ?: ""),
      )
      promise.resolve(result)
    }
  }
}

private class NoOpCallback : UrlRequest.Callback() {
  override fun onRedirectReceived(req: UrlRequest, info: UrlResponseInfo, newUrl: String) =
    req.cancel()
  override fun onResponseStarted(req: UrlRequest, info: UrlResponseInfo) =
    req.cancel()
  override fun onReadCompleted(req: UrlRequest, info: UrlResponseInfo, buf: java.nio.ByteBuffer) {}
  override fun onSucceeded(req: UrlRequest, info: UrlResponseInfo) {}
  override fun onFailed(req: UrlRequest, info: UrlResponseInfo?, error: org.chromium.net.CronetException) {}
  override fun onCanceled(req: UrlRequest, info: UrlResponseInfo?) {}
}

private fun isUnsafeRedirect(newLocationUrl: String): Boolean {
  return try {
    val uri = android.net.Uri.parse(newLocationUrl)
    val scheme = uri.scheme?.lowercase() ?: return true
    val host = uri.host?.lowercase() ?: return true
    if (scheme != "https") return true
    if (host == "localhost" || host.endsWith(".localhost")) return true
    isUnsafeHost(host)
  } catch (_: Throwable) {
    true
  }
}

private fun isUnsafeHost(host: String): Boolean {
  val h = host.removeSurrounding("[", "]")
  val inet = parseLiteralIp(h) ?: return false
  return when (inet) {
    is java.net.Inet4Address ->
      inet.isAnyLocalAddress() ||
      inet.isLoopbackAddress() ||
      inet.isSiteLocalAddress() ||
      inet.isLinkLocalAddress() ||
      isCgnat(inet)
    is java.net.Inet6Address ->
      inet.isAnyLocalAddress() ||
      inet.isLoopbackAddress() ||
      inet.isLinkLocalAddress() ||
      isUniqueLocal(inet)
    else -> false
  }
}

private fun parseLiteralIp(host: String): java.net.InetAddress? {
  if (host.contains(':')) {
    if (!host.matches(Regex("""^[0-9a-fA-F:.]+$"""))) return null
    return try {
      val addr = java.net.InetAddress.getByName(host)
      if (addr is java.net.Inet6Address) addr else null
    } catch (_: Throwable) { null }
  }
  val parts = host.split('.')
  if (parts.size != 4) return null
  val bytes = ByteArray(4)
  for (i in parts.indices) {
    val p = parts[i]
    if (p.isEmpty() || p.length > 3) return null
    val n = p.toIntOrNull() ?: return null
    if (n < 0 || n > 255) return null
    bytes[i] = n.toByte()
  }
  return try { java.net.InetAddress.getByAddress(host, bytes) } catch (_: Throwable) { null }
}

private fun isCgnat(ip: java.net.Inet4Address): Boolean {
  val a = ip.address[0].toInt() and 0xff
  val b = ip.address[1].toInt() and 0xff
  return a == 100 && b in 64..127
}

private fun isUniqueLocal(ip: java.net.Inet6Address): Boolean {
  val first = ip.address[0].toInt() and 0xff
  return first == 0xfc || first == 0xfd
}
