package com.pokev.sound

import android.media.AudioAttributes
import android.media.MediaPlayer
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.util.concurrent.ConcurrentHashMap

/**
 * Reproduce sonidos cortos de los minijuegos: "raw:<nombre>" (res/raw) o una URL
 * (gritos de Pokémon). Con MediaPlayer para no sumar una dependencia nativa.
 */
class SoundModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  // Referencia viva hasta que termine, si no el GC corta el sonido a la mitad.
  private val playing = ConcurrentHashMap.newKeySet<MediaPlayer>()

  override fun getName() = "PokevSound"

  @ReactMethod
  fun play(uri: String, volume: Double) {
    val player = MediaPlayer()
    try {
      player.setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_GAME)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build(),
      )
      if (uri.startsWith("raw:")) {
        val id = ctx.resources.getIdentifier(uri.removePrefix("raw:"), "raw", ctx.packageName)
        ctx.resources.openRawResourceFd(id).use { player.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
      } else {
        player.setDataSource(uri)
      }
      player.setVolume(volume.toFloat(), volume.toFloat())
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
}

class SoundPackage : ReactPackage {
  @Deprecated("Módulo legacy: lo carga la interop de TurboModules (useTurboModuleInterop, activa en new arch).")
  override fun createNativeModules(ctx: ReactApplicationContext): List<NativeModule> = listOf(SoundModule(ctx))

  override fun createViewManagers(ctx: ReactApplicationContext): List<ViewManager<in Nothing, in Nothing>> = emptyList()
}
