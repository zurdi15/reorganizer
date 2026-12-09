import { flushPromises } from '@vue/test-utils'

// Vue descarta un click que llega en el mismo milisegundo en que se enganchó
// el listener si otro listener del mismo evento ya lo había sellado (AuButton
// escucha también en captura). Esperar 2 ms antes de pulsar un botón recién
// pintado hace el test determinista; una persona nunca pulsa tan rápido.
export async function rendered() {
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 2))
}
