import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'
import { toast } from 'audhumla'

import { ApiError, OfflineError } from '@/api/client'
import {
  deleteSession,
  type ResumeState,
  UploadAbortError,
  type UploadMetrics,
  uploadFile,
  UploadSkippedError,
} from '@/api/uploads'
import { i18n } from '@/i18n'
import {
  dropLegacyStorage,
  loadPersistedUploads,
  persistUpload,
  removePersistedUpload,
  type PersistedUpload,
} from '@/lib/uploadPersistence'
import { isNotStored } from '@/lib/sidecars'
import { recordUploadMetric } from '@/lib/uploadMetrics'

// Cola de subidas (fase 11, feature estrella). Agnóstica de vista: las
// subidas siguen en background al navegar y el slab CTA del nav muestra el
// lote (contrato del shell, abajo). Un archivo por request (progreso XHR
// real por archivo) con concurrencia 2: suficiente paralelismo para tapar
// la latencia sin saturar la radio del móvil.

export type UploadKind = 'image' | 'video' | 'other'
// `skipped`: ese nombre ya estaba en la bandeja y el ajuste de duplicados de
// subida es `skip` — estado TERMINAL y de éxito, no un error (sin reintento:
// volvería a saltarse; lo que cambia el resultado es el ajuste, en Ajustes)
export type UploadStatus = 'queued' | 'uploading' | 'done' | 'error' | 'canceled' | 'skipped'

export interface UploadItem {
  id: number
  file: File
  name: string
  size: number
  // de file.type (MIME del picker): decide miniatura vs icono
  kind: UploadKind
  status: UploadStatus
  // 0..1 sobre bytes reales (xhr.upload.onprogress)
  progress: number
  // slug i18n (errors.*) cuando status === 'error'
  errorSlug?: string
  // (la miniatura ya no vive aquí: la crea y la revoca la fila montada —
  // con la lista virtualizada solo hay blob URLs de lo visible, no miles)
  // lote del slab al que pertenece (ver beginBatchIfDrained)
  batch: number
  localDuplicate?: boolean
  metrics?: UploadMetrics
}

export const UPLOAD_CONCURRENCY = 2

// una subida que no terminó cuando se cerró la app: el navegador guarda sus
// datos, no el archivo (ver lib/uploadPersistence). Vuelve a la cola cuando
// se elige de nuevo ese archivo, y sigue desde lo que el servidor ya tiene.
export type InterruptedUpload = PersistedUpload

// Costura para el refresh del input al drenar la cola: el backend ya emite
// input-changed por WS al terminar cada upload, pero si el socket está caído
// el usuario vería un listado viejo — cinturón y tirantes. Import PEREZOSO:
// stores/input.ts lo escribe la oleada C3 en paralelo; así no hay
// acoplamiento de orden de carga y los tests lo reemplazan con vi.spyOn
// sobre este objeto sin necesitar que el módulo exista.
export const drainHooks = {
  async refreshInput(): Promise<void> {
    try {
      const { useInputStore } = await import('@/stores/input')
      await useInputStore().refresh()
    } catch {
      // el refresh falló (red, backend): no es fatal — el evento WS
      // input-changed sigue cubriendo el refresco del listado
    }

  },
}

let nextId = 1

function kindFor(file: File): UploadKind {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  return 'other'
}

// cede el hilo entre tandas del enqueue. requestIdleCallback CON TECHO: cede
// de verdad cuando el hilo está ocupado pero garantiza avance en 100 ms. rAF
// no vale aquí — en segundo plano NO dispara, y el usuario que cambia de app
// a mitad de elegir 2000 fotos se encontraba el encolado congelado al volver.
function scheduleIdle(fn: () => void): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => fn(), { timeout: 100 })
  else setTimeout(fn, 0)
}

// throttle del progreso: xhr.upload.onprogress dispara decenas de veces por
// segundo; una barra no necesita más de ~12 fps, y así se recorta la reactividad
const PROGRESS_MIN_MS = 80

function slugFor(error: unknown): string {
  if (error instanceof OfflineError) return 'offline'
  if (error instanceof ApiError) return error.slug
  return 'generic'
}

// el mismo archivo elegido otra vez: mismo nombre y tamaño. La fecha solo
// desempata (algún selector de Android no la conserva entre una vez y otra).
function findInterrupted(list: InterruptedUpload[], file: File): InterruptedUpload | undefined {
  const candidates = list.filter((record) => record.name === file.name && record.size === file.size)
  return candidates.find((record) => record.lastModified === file.lastModified) ?? candidates[0]
}

export const useUploadsStore = defineStore('uploads', () => {
  const items = ref<UploadItem[]>([])
  const interrupted = ref<InterruptedUpload[]>([])

  // ---- CONTRATO DEL SHELL (slab CTA del nav) — conservar tal cual ----
  //   active: hay subidas en curso (queued/uploading)
  //   done/total: progreso del LOTE actual (se resetean al arrancar un lote
  //   nuevo tras un drenado)
  //   skipped: archivos del lote que ya estaban en la bandeja. Fuera de
  //   `done` a propósito (nada se subió), pero cuentan como resueltos: el
  //   badge del nav suma `processed` para no quedarse clavado en 2/5
  const active = ref(false)
  const paused = ref(false)
  const done = ref(0)
  const total = ref(0)
  const skipped = ref(0)
  const processed = computed(() => done.value + skipped.value)

  // los BYTES del lote: lo que suman sus archivos y lo ya resuelto (subido o
  // saltado). La barra del resumen va por bytes, no por archivos: un vídeo de
  // 3 GB no puede tenerla quieta en «0 de 1» diez minutos. Mantenidos en cada
  // cambio de progreso (O(1)), como los contadores de abajo.
  const batchBytes = ref(0)
  const batchDoneBytes = ref(0)
  // bytes que han cruzado la red en la sesión (solo crece): de aquí sale la
  // velocidad. Lo saltado no cuenta: no viajó.
  const sentBytes = ref(0)

  // Contadores por estado para el resumen ("3 subiendo · 12 en cola · …"),
  // MANTENIDOS en cada transición en vez de derivados con un barrido. Antes
  // eran un computed O(n) que se invalidaba en cada archivo terminado, y
  // junto con pump()+checkDrain() hacían TRES recorridos completos por
  // settle: 2000 archivos = ~9 s de hilo principal (coste cuadrático). Ahora
  // cada archivo que termina cuesta O(1).
  const stats = reactive({ queued: 0, uploading: 0, done: 0, error: 0, canceled: 0, skipped: 0 })

  // índice del primer item que PUEDE seguir en cola. Invariante: nada por
  // delante de `cursor` está `queued`, así que pump() reanuda el barrido
  // desde aquí en vez de empezar de cero cada vez. Se rebobina cuando algo
  // vuelve a la cola y se ajusta cuando se borra un item por delante.
  let cursor = 0

  // TODA transición de estado pasa por aquí: es lo que mantiene honestos los
  // contadores (y con ellos el resumen, el drenado y el badge del nav)
  function setStatus(item: UploadItem, next: UploadStatus) {
    if (item.status === next) return
    stats[item.status]--
    stats[next]++
    item.status = next
    if (next === 'done' || next === 'canceled' || next === 'skipped') forget(item)
    else persist(item, true)
    // un item revivido puede estar DETRÁS del cursor (retry de algo viejo):
    // rebobinar es O(1) y el siguiente pump ya lo encuentra
    if (next === 'queued') cursor = 0
  }

  // abort() de las subidas en vuelo, por id — funciones fuera del estado
  // reactivo (no son datos, no deben proxificarse ni serializarse)
  const aborts = new Map<number, () => void>()

  // estado de reanudación por item (uploadId + received): un retry CONTINÚA la
  // subida por trozos desde donde iba, no la reempieza (clave con GB en juego).
  // Fuera del estado reactivo: lo muta el api en cada trozo.
  const resumes = new Map<number, ResumeState>()

  const persistTimers = new Map<number, ReturnType<typeof setTimeout>>()

  function persist(item: UploadItem, immediate = false) {
    const timer = persistTimers.get(item.id)
    if (timer) clearTimeout(timer)
    const write = () => {
      persistTimers.delete(item.id)
      const resume = resumes.get(item.id)
      // sus datos y su sesión, NUNCA item.file: guardar el File copia sus
      // bytes al almacenamiento del navegador (ver lib/uploadPersistence)
      void persistUpload({
        id: item.id,
        name: item.name,
        size: item.size,
        lastModified: item.file.lastModified,
        kind: item.kind,
        uploadId: resume?.uploadId,
        received: resume?.received,
        updatedAt: Date.now(),
      })
    }
    if (immediate) write()
    else persistTimers.set(item.id, setTimeout(write, 250))
  }

  function forget(item: UploadItem) {
    const timer = persistTimers.get(item.id)
    if (timer) clearTimeout(timer)
    persistTimers.delete(item.id)
    void removePersistedUpload(item.id)
  }

  function resumeFor(id: number): ResumeState {
    let state = resumes.get(id)
    if (!state) {
      state = {}
      resumes.set(id, state)
    }
    return state
  }

  // nº de lote: un lote nuevo empieza en el primer enqueue/retry tras un
  // drenado; los items llevan su nº para saber si cuentan en el slab actual
  let batchSeq = 0

  // TODO cambio de progreso pasa por aquí: mantiene los bytes del lote (si el
  // item es del lote en curso) y los de red (si viajaron de verdad)
  function setProgress(item: UploadItem, fraction: number, travelled = true) {
    const delta = (fraction - item.progress) * item.size
    item.progress = fraction
    if (item.batch === batchSeq) batchDoneBytes.value += delta
    if (travelled && delta > 0) sentBytes.value += delta
  }

  // un item sale del lote en curso (cancelado): sus bytes dejan de contar
  function leaveBatchBytes(item: UploadItem) {
    if (item.batch !== batchSeq) return
    batchBytes.value -= item.size
    batchDoneBytes.value -= item.progress * item.size
  }

  function joinBatchBytes(item: UploadItem) {
    batchBytes.value += item.size
    batchDoneBytes.value += item.progress * item.size
  }

  function beginBatchIfDrained() {
    if (active.value) return
    batchSeq++
    done.value = 0
    total.value = 0
    skipped.value = 0
    batchBytes.value = 0
    batchDoneBytes.value = 0
    active.value = true
  }

  // suma el item al lote actual si aún no está contado (retry de un item de
  // un lote anterior mientras corre uno nuevo: el slab no debe descuadrarse)
  function joinBatch(item: UploadItem) {
    if (item.batch === batchSeq) return
    item.batch = batchSeq
    total.value++
    joinBatchBytes(item)
  }

  // fuente única (picker, drag&drop, y en v1.1 Web Share Target): File[].
  // Empuja por TANDAS cediendo el hilo entre ellas: seleccionar cientos/miles
  // de ficheros ya no congela la UI (el freeze de "se queda pillado" al elegir
  // en el móvil). El total del lote se cuenta de una para que el slab lo
  // muestre completo desde el primer instante.
  function enqueue(files: File[] | FileList) {
    const picked = Array.from(files)
    // los .LRF de DJI (copias del vídeo en baja resolución) no se guardan: ni
    // entran en la cola, así que no gastan red; se avisa de cuántos
    const list = picked.filter((file) => !isNotStored(file.name))
    const dropped = picked.length - list.length
    if (dropped > 0) toast.info(i18n.global.t('upload.toastNotStored', { n: dropped }, dropped))
    if (list.length === 0) return
    beginBatchIfDrained()
    total.value += list.length
    for (const file of list) batchBytes.value += file.size
    const seen = new Set(
      items.value
        .filter((item) => item.status !== 'canceled')
        .map((item) => `${item.name}\u0000${item.size}\u0000${item.file.lastModified}`),
    )
    let i = 0
    const CHUNK = 50

    function pushChunk() {
      const end = Math.min(i + CHUNK, list.length)
      for (; i < end; i++) {
        const file = list[i]
        const item: UploadItem = {
          id: nextId++,
          file,
          name: file.name,
          size: file.size,
          kind: kindFor(file),
          status: 'queued',
          progress: 0,
          batch: batchSeq,
          localDuplicate: seen.has(`${file.name}\u0000${file.size}\u0000${file.lastModified}`),
        }
        seen.add(`${file.name}\u0000${file.size}\u0000${file.lastModified}`)
        stats.queued++ // nace en cola (aún no está en la lista: sin setStatus)
        items.value.push(item)
        // ¿se cortó en una sesión anterior? sigue desde lo que el servidor ya tiene
        const previous =
          interrupted.value.length > 0 && !item.localDuplicate
            ? findInterrupted(interrupted.value, file)
            : undefined
        if (previous) {
          interrupted.value = interrupted.value.filter((record) => record !== previous)
          void removePersistedUpload(previous.id)
          if (previous.uploadId) {
            resumes.set(item.id, { uploadId: previous.uploadId, received: previous.received })
            setProgress(item, (previous.received ?? 0) / Math.max(1, file.size), false)
          }
        }
        persist(item, true)
        if (item.localDuplicate) {
          setStatus(item, 'skipped')
          setProgress(item, 1, false)
          item.errorSlug = 'local_duplicate'
          skipped.value++
        }
      }
      pump() // arranca subidas en cuanto hay items (no espera a toda la tanda)
      if (i === list.length) checkDrain()
      if (i < list.length) scheduleIdle(pushChunk)
    }
    pushChunk()
  }

  // arranca subidas hasta llenar la concurrencia — idempotente: se llama en
  // cada settle y al volver a foreground (visibilitychange). El en-vuelo sale
  // del contador y el siguiente candidato del cursor: cero recorridos de la
  // lista (start() marca `uploading`, así que el índice avanza a la vuelta).
  function pump() {
    if (paused.value) return
    while (stats.uploading < UPLOAD_CONCURRENCY && cursor < items.value.length) {
      const item = items.value[cursor]
      if (item.status === 'queued') start(item)
      else cursor++
    }
  }

  function markSkipped(item: UploadItem) {
    setStatus(item, 'skipped')
    setProgress(item, 1, false)
    item.errorSlug = undefined
    skipped.value++
    resumes.delete(item.id)
  }

  function start(item: UploadItem) {
    setStatus(item, 'uploading')
    // no se resetea progress: en un retry se reanuda desde el % ya subido
    let lastTs = 0
    const { promise, abort } = uploadFile(item.file, {
      resume: resumeFor(item.id),
      onResume: () => persist(item, true),
      onProgress: (fraction) => {
        // throttle: aplica como mucho ~12 veces/seg, pero SIEMPRE el 1 final
        // (que la barra llegue a tope) para no dejarla congelada a medias
        const now = Date.now()
        if (fraction < 1 && now - lastTs < PROGRESS_MIN_MS) return
        lastTs = now
        setProgress(item, fraction)
        persist(item)
      },
      onMetrics: (metrics) => {
        item.metrics = metrics
        persist(item)
      },
    })
    aborts.set(item.id, abort)
    promise
      .then((results) => {
        // el server puede haber saltado el archivo al finalizar (otra subida
        // ganó la carrera con ese mismo nombre): el resultado lo dice
        if (results?.[0]?.status === 'skipped') {
          markSkipped(item)
          return
        }
        setStatus(item, 'done')
        setProgress(item, 1)
        done.value++
        resumes.delete(item.id) // sesión ya consumida por complete
        recordUploadMetric({
          uploadId: item.id,
          status: 'done',
          timestamp: Date.now(),
          ...(item.metrics ?? { durationMs: 0, chunkErrors: 0, retries: 0, speedBps: 0 }),
        })
      })
      .catch((error: unknown) => {
        // cancel() marca ANTES de abortar; el rechazo del XHR llega después
        // y aquí se respeta — un abort jamás se disfraza de error
        if (item.status === 'canceled' || error instanceof UploadAbortError) {
          setStatus(item, 'canceled')
        } else if (error instanceof UploadSkippedError) {
          // ni se abrió sesión: el nombre ya estaba en la bandeja
          markSkipped(item)
        } else {
          // se CONSERVA la sesión (resumes) para reanudar en el retry
          setStatus(item, 'error')
          item.errorSlug = slugFor(error)
          persist(item, true)
          recordUploadMetric({
            uploadId: item.id,
            status: 'error',
            timestamp: Date.now(),
            ...(item.metrics ?? { durationMs: 0, chunkErrors: 0, retries: 0, speedBps: 0 }),
          })
        }
      })
      .finally(() => {
        aborts.delete(item.id)
        pump()
        checkDrain()
      })
  }

  function checkDrain() {
    if (!active.value) return
    if (stats.queued > 0 || stats.uploading > 0) return
    active.value = false
    if (done.value > 0) {
      // el lote subió algo: refresh del input (ver drainHooks) + toast ok
      void drainHooks.refreshInput()
      toast.success(
        i18n.global.t('upload.toastDone', { n: done.value }, done.value),
      )
    }
    if (skipped.value > 0) {
      // aviso aparte (y no de error): los saltados no cambiaron la bandeja,
      // pero el usuario tiene que enterarse de que no se subieron
      toast.info(
        i18n.global.t('upload.toastSkipped', { n: skipped.value }, skipped.value),
      )
    }
  }

  function retry(id: number) {
    const item = items.value.find((i) => i.id === id)
    if (!item || (item.status !== 'error' && item.status !== 'canceled')) return
    beginBatchIfDrained()
    // un cancelado del lote en curso dejó de contar sus bytes: vuelven
    if (item.status === 'canceled' && item.batch === batchSeq) joinBatchBytes(item)
    joinBatch(item)
    setStatus(item, 'queued')
    // no se resetea progress: el retry REANUDA desde el % ya subido
    item.errorSlug = undefined
    pump()
  }

  // una sola pasada: encadenar retry(id) hacía un find() por cada fallido
  function retryFailed() {
    if (stats.error === 0) return
    beginBatchIfDrained()
    for (const item of items.value) {
      if (item.status !== 'error') continue
      joinBatch(item)
      setStatus(item, 'queued')
      item.errorSlug = undefined
    }
    pump()
  }

  // libera la sesión de subida por trozos en el servidor (su .part, que con
  // varios GB pesa) y olvida su estado de reanudación
  function dropSession(id: number) {
    const state = resumes.get(id)
    if (state?.uploadId) deleteSession(state.uploadId)
    resumes.delete(id)
    const item = items.value.find((candidate) => candidate.id === id)
    if (item) forget(item)
  }

  function cancel(id: number) {
    const index = items.value.findIndex((i) => i.id === id)
    if (index === -1) return
    const item = items.value[index]
    if (item.status === 'queued') {
      // nunca llegó a la red: fuera de la lista y su hueco del contador del
      // lote se devuelve (el slab no muestra fantasmas)
      dropSession(id)
      stats.queued-- // sale de la lista entera, no cambia de estado
      forget(item)
      items.value.splice(index, 1)
      // el borrado corre los índices: el cursor apuntaría un item más allá
      if (index < cursor) cursor--
      leaveBatchBytes(item)
      if (item.batch === batchSeq && total.value > 0) total.value--
      forget(item)
      checkDrain()
    } else if (item.status === 'uploading') {
      // marcar ANTES de abortar (ver el catch de start)
      setStatus(item, 'canceled')
      leaveBatchBytes(item)
      aborts.get(id)?.()
      dropSession(id)
    }
  }

  // suelta todo lo que aún no salió. Una sola pasada — encadenar cancel(id)
  // por item hacía findIndex+splice (y su reactividad) N veces.
  function cancelPending() {
    if (stats.queued === 0) return
    const keep: UploadItem[] = []
    for (const item of items.value) {
      if (item.status !== 'queued') {
        keep.push(item)
        continue
      }
      dropSession(item.id)
      stats.queued--
      leaveBatchBytes(item)
      if (item.batch === batchSeq && total.value > 0) total.value--
    }
    items.value = keep
    cursor = 0 // la lista se ha reconstruido: el cursor viejo ya no vale
    checkDrain()
  }

  // «Cancelar» del resumen: lo que está en cola y lo que está subiendo
  function cancelAll() {
    for (const item of items.value.filter((candidate) => candidate.status === 'uploading')) {
      cancel(item.id)
    }
    cancelPending()
  }

  // «Descartar» lo que no terminó en una sesión anterior: fuera de la lista
  // y, si llegó a abrir sesión, sus bytes a medias fuera del servidor
  function discardInterrupted() {
    for (const record of interrupted.value) {
      if (record.uploadId) deleteSession(record.uploadId)
      void removePersistedUpload(record.id)
    }
    interrupted.value = []
  }

  // limpia SOLO lo terminado-bien (done/skipped) y lo cancelado a propósito.
  // Los fallidos (error) se QUEDAN: son justo lo que el usuario quiere
  // reintentar, no lo que quiere barrer. No toca done/total: son la foto del
  // LOTE.
  function clearFinished() {
    const keep: UploadItem[] = []
    for (const item of items.value) {
      if (item.status === 'done' || item.status === 'canceled' || item.status === 'skipped') {
        forget(item)
        resumes.delete(item.id)
        stats[item.status]--
      } else {
        keep.push(item)
      }
    }
    items.value = keep
    cursor = 0 // la lista se ha reconstruido: el cursor viejo ya no vale
  }

  // al arrancar: lo que quedó sin subir la última vez se lista (no se puede
  // seguir solo: el navegador no guarda los archivos) y las bases de antes,
  // que sí los guardaban, se borran
  async function restorePersisted() {
    dropLegacyStorage()
    const saved = await loadPersistedUploads()
    if (saved.length === 0) return
    const live = new Set(items.value.map((item) => item.id))
    interrupted.value = saved.filter((record) => !live.has(record.id))
    nextId = Math.max(nextId, ...saved.map((record) => record.id + 1))
  }

  function pause() {
    paused.value = true
  }

  function resume() {
    paused.value = false
    pump()
  }

  // los cortados por la RED (offline) vuelven solos a la cola: su sesión por
  // trozos sigue viva, así que continúan desde received sin re-subir los GB ya
  // enviados. Pasa al volver la conexión y al volver a la app (iOS suspende
  // los XHR en segundo plano y los rechaza como red caída).
  function resumeOffline() {
    for (const item of items.value) {
      if (item.status === 'error' && item.errorSlug === 'offline') {
        beginBatchIfDrained()
        joinBatch(item)
        setStatus(item, 'queued')
        item.errorSlug = undefined
        persist(item, true)
      }
    }
    pump()
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resumeOffline()
  })
  window.addEventListener('online', resumeOffline)

  void restorePersisted()

  return {
    items,
    active,
    paused,
    done,
    total,
    skipped,
    processed,
    batchBytes,
    batchDoneBytes,
    sentBytes,
    stats,
    enqueue,
    pump,
    retry,
    retryFailed,
    cancel,
    cancelPending,
    cancelAll,
    clearFinished,
    interrupted,
    discardInterrupted,
    pause,
    resume,
  }
})
