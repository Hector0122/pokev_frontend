package com.pokev.sound

import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.SoundPool
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

/**
 * Sonidos de los minijuegos, sin dependencias nativas extra:
 * - "raw:<nombre>" (efectos de res/raw) → SoundPool: precargados y sin retraso al tocar.
 * - URL (gritos de Pokémon) → se bajan una vez a la caché del teléfono y se tocan con MediaPlayer.
 */
class SoundModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  private val attributes =
    AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_GAME)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

  private val pool = SoundPool.Builder().setMaxStreams(6).setAudioAttributes(attributes).build()
  private val soundIds = ConcurrentHashMap<String, Int>() // nombre → id de SoundPool
  private val ready = ConcurrentHashMap.newKeySet<Int>()
  private val playWhenReady = ConcurrentHashMap<Int, Float>() // tocados antes de terminar de cargar

  // Referencia viva hasta que termine, si no el GC corta el grito a la mitad.
  private val playing = ConcurrentHashMap.newKeySet<MediaPlayer>()

  init {
    pool.setOnLoadCompleteListener { p, id, status ->
      if (status == 0) {
        ready.add(id)
        playWhenReady.remove(id)?.let { volume -> p.play(id, volume, volume, 1, 0, 1f) }
      }
    }
  }

  override fun getName() = "PokevSound"

  @ReactMethod
  fun preload(names: ReadableArray) {
    for (i in 0 until names.size()) names.getString(i)?.let { soundId(it) }
  }

  @ReactMethod
  fun play(uri: String, volume: Double) {
    val v = volume.toFloat()
    if (uri.startsWith("raw:")) {
      val id = soundId(uri.removePrefix("raw:")) ?: return
      if (ready.contains(id)) pool.play(id, v, v, 1, 0, 1f) else playWhenReady[id] = v
      return
    }
    // La red no puede ir en el hilo de los módulos nativos.
    Thread { playStream(cachedCopy(uri)?.path ?: uri, v) }.start()
  }

  private fun soundId(name: String): Int? {
    soundIds[name]?.let { return it }
    val res = ctx.resources.getIdentifier(name, "raw", ctx.packageName)
    if (res == 0) return null
    return pool.load(ctx, res, 1).also { soundIds[name] = it }
  }

  /** Baja el archivo una sola vez; null si no hay red (entonces se intenta en streaming). */
  private fun cachedCopy(url: String): File? =
    try {
      val file = File(File(ctx.cacheDir, "cries"), Integer.toHexString(url.hashCode()) + ".ogg")
      if (!file.exists()) {
        file.parentFile?.mkdirs()
        val tmp = File(file.path + ".tmp")
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 8000
        connection.readTimeout = 8000
        try {
          connection.inputStream.use { input -> tmp.outputStream().use { input.copyTo(it) } }
        } finally {
          connection.disconnect()
        }
        tmp.renameTo(file) // atómico: nunca queda un .ogg a medio bajar
      }
      file
    } catch (e: Exception) {
      null
    }

  private fun playStream(source: String, volume: Float) {
    val player = MediaPlayer()
    try {
      player.setAudioAttributes(attributes)
      player.setDataSource(source)
      player.setVolume(volume, volume)
      player.setOnPreparedListener { it.start() }
      player.setOnCompletionListener { release(it) }
      player.setOnErrorListener { p, _, _ -> release(p); true }
      playing.add(player)
      player.prepareAsync()
    } catch (e: Exception) {
      release(player) // sin sonido no es un error para el juego
    }
  }

  private fun release(player: MediaPlayer) {
    playing.remove(player)
    player.release()
  }

  override fun invalidate() {
    pool.release()
    playing.forEach { it.release() }
    playing.clear()
    super.invalidate()
  }
}

class SoundPackage : ReactPackage {
  @Deprecated("Módulo legacy: lo carga la interop de TurboModules (useTurboModuleInterop, activa en new arch).")
  override fun createNativeModules(ctx: ReactApplicationContext): List<NativeModule> = listOf(SoundModule(ctx))

  override fun createViewManagers(ctx: ReactApplicationContext): List<ViewManager<in Nothing, in Nothing>> = emptyList()
}
