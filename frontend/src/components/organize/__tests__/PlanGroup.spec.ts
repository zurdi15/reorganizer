import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import PlanGroup from '../PlanGroup.vue'
import { createI18nInstance } from '@/i18n'
import type { JobItem } from '@/types/api'

function item(id: number, over: Partial<JobItem> = {}): JobItem {
  return {
    id,
    job_id: 3,
    source_path: `DJI_${id}.MP4`,
    size_bytes: 2048,
    media_type: 'video',
    orientation: 'horizontal',
    taken_at: null,
    camera_make: null,
    camera_model: null,
    matched_rule_id: 1,
    planned_dest: `d/video/DJI_${id}.MP4`,
    final_dest: null,
    status: 'planned',
    error: null,
    content_hash: null,
    collision: false,
    ...over,
  }
}

describe('PlanGroup', () => {
  it('marks the rows whose video discards its LRF, with an accessible name', async () => {
    const rows = [item(1, { sidecars: ['DJI_1.LRF'] }), item(2)].map((it) => ({
      item: it,
      relDest: `video/${it.source_path}`,
      filename: it.source_path,
    }))
    const wrapper = mount(PlanGroup, {
      props: { group: { subfolder: 'video', rows } },
      global: { plugins: [createI18nInstance()] },
    })
    await wrapper.get('button').trigger('click')

    const planRows = wrapper.findAll('[data-testid="plan-row"]')
    expect(planRows[0].get('[data-testid="plan-row-sidecar"]').attributes('aria-label')).toBe('su LRF se descarta')
    expect(planRows[1].find('[data-testid="plan-row-sidecar"]').exists()).toBe(false)
  })
})
