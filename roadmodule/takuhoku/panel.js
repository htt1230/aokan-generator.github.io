const icons = {
  box: 'M12 2 22 7.5V17L12 22 2 17V7.5Z M2 7.5 12 13 22 7.5 M12 13V22',
  walk: 'M15 3.5a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 1 1 3.2 0 M5 12l2-4 5-1 4 5h4 M12 7l-2 7 5 3 1 5 M10 14l-2 4-5 3',
  grid: 'M3 3H21V21H3Z M3 9H21M3 15H21M9 3V21M15 3V21',
  settings:
    'M3 6h4m4 0h10M3 17h11m4 0h3M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  top: 'M3 3H21V21H3Z M3 12H21 M12 3V21',
  side: 'M2 18H22M4 14H11V9H20V14Z',
  curb: 'M2 16H10V9L12 7H22 M2 20H22M14 7V16H22',
  drain: 'M2 5H22V19H2Z M6 5V19 M10 5V19 M14 5V19 M18 5V19 M2 12H22',
  close: 'M5 5L19 19M19 5L5 19',
  reset: 'M4 10A8 8 0 1 1 5 17 M4 4V10H10',
}
for (const el of document.querySelectorAll('[data-icon]')) {
  el.insertAdjacentHTML(
    'afterbegin',
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
      icons[el.dataset.icon] +
      '"/></svg>',
  )
}

export function panel(data, changed) {
  const $ = (s) => document.querySelector(s)
  const initial = structuredClone(data)
  const grid = $('#grid')
  const setGrid = () => grid.setAttribute('aria-pressed', data.display.grid)
  const sync = [setGrid]
  const refresh = () => sync.forEach((fn) => fn())
  grid.onclick = () => {
    data.display.grid = !data.display.grid
    refresh()
    changed('display')
  }
  const toggle = () => {
    $('aside').hidden = !$('aside').hidden
    $('#open').setAttribute('aria-expanded', !$('aside').hidden)
  }
  $('#open').onclick = toggle
  $('#close').onclick = toggle
  $('#reset').onclick = () => {
    Object.assign(data, structuredClone(initial))
    refresh()
    changed('all')
  }
  const d = data.drains
  const sections = [
    [
      'curb',
      '歩道・縁石',
      [
        ['walk', '歩道高', 0.06, 0.24, 0.005, 'mm'],
        ['height', '縁石高', 0.05, 0.25, 0.005, 'mm'],
        ['width', '縁石幅', 0.12, 0.3, 0.01, 'mm'],
        ['length', 'ブロック長', 0.35, 1.2, 0.05, 'mm'],
        ['bevel', '面取り', 0.003, 0.03, 0.001, 'mm'],
        ['low', '切り下げ高', 0.005, 0.05, 0.005, 'mm'],
        ['transition', 'すり付け長', 0.5, 2.5, 0.1, 'm'],
      ],
    ],
    [
      'drains',
      '排水設備（推定位置）',
      [
        [
          'type',
          '種類',
          ['格子型', '細目格子型', '並列スリット型', '横断側溝型', '集水桝型', 'コンクリート蓋'],
        ],
        ['width', '幅', 0.25, 0.65, 0.01, 'mm'],
        ['length', '長さ', 0.35, 1.2, 0.01, 'mm'],
        ['thickness', '蓋の厚さ', 0.02, 0.09, 0.005, 'mm'],
        ['pitch', '格子間隔', 0.025, 0.08, 0.001, 'mm'],
        ['axis', '格子の向き', ['道路と平行', '道路と直角']],
        ['offset', '縁石から', 0.02, 0.5, 0.01, 'mm'],
        ...d.points.map(([i, s], n) => [
          n,
          ['西・北側', '西・南側', '東・北側', '南・東側'][n],
          data.arms[i].start + 0.6,
          data.arms[i].end - 0.6,
          0.01,
          'm',
        ]),
        ['auto', '等間隔で追加（推定）'],
        ['interval', '追加間隔', 1.5, 7, 0.1, 'm'],
      ],
    ],
    [
      'display',
      '舗装材質',
      [
        ['normal', '法線強度', 0, 1.5, 0.01],
        ['roughness', '粗さ', 0.2, 1, 0.01],
        ['scale', 'テクスチャ倍率', 0.5, 2, 0.05],
      ],
    ],
    [
      'display',
      '表示・光源',
      [
        ['azimuth', '太陽の方位', 0, 360, 1, '°'],
        ['shadow', '影'],
        ['grid', 'グリッド'],
        ['wire', 'ワイヤーフレーム'],
      ],
    ],
  ]
  for (const [group, title, items] of sections) {
    const details = document.createElement('details')
    details.open = group === 'curb' || group === 'drains'
    details.innerHTML = '<summary>' + title + '</summary>'
    $('#fields').append(details)
    for (const [key, name, min, max, step, unit = ''] of items) {
      const label = document.createElement('label'),
        value = document.createElement('span')
      const select = Array.isArray(min),
        toggle = min === undefined
      const field = document.createElement(select ? 'select' : 'input')
      if (select) min.forEach((item, i) => field.add(new Option(item, i)))
      else if (toggle) field.type = 'checkbox'
      else Object.assign(field, { type: 'range', min, max, step })
      const ref = () => (typeof key === 'number' ? [data.drains.points[key], 2] : [data[group], key])
      const read = () => {
        const [obj, k] = ref(),
          v = obj[k]
        if (toggle) field.checked = v
        else field.value = v
        if (!toggle && !select) value.textContent = (unit === 'mm' ? Math.round(v * 1000) : v) + ' ' + unit
        if (key === 'interval') field.disabled = !data.drains.auto
      }
      sync.push(read)
      field.oninput = () => {
        const [obj, k] = ref()
        obj[k] = toggle ? field.checked : +field.value
        refresh()
        changed(group, key)
      }
      label.append(name, value, field)
      details.append(label)
    }
  }
  refresh()
}
