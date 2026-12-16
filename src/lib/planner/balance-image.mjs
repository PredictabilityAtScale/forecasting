// Draw from the diagram's labels and SVG paths, independent of the viewport.
// Neither chat nor the rest of the page is captured.
const ink = '#1e2b37'
const blue = '#244da3'
const green = '#96c934'
const orange = '#ff873c'
const pen = (size) => '600 ' + size + 'px "Planner Caveat", cursive'
const sans = '17px system-ui, sans-serif'

async function diagramPng(paper) {
  await document.fonts.load(pen(26)).catch(() => {})
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const width = 1120
  function wrap(text, font, space) {
    ctx.font = font
    const lines = []
    let line = ''
    for (const word of text.trim().split(/\s+/)) {
      if (line && ctx.measureText(line + ' ' + word).width > space) {
        lines.push(line)
        line = ''
      }
      if (line) line += ' '
      for (const ch of word) {
        if (ctx.measureText(line + ch).width > space) {
          lines.push(line)
          line = ''
        }
        line += ch
      }
    }
    return [...lines, line]
  }
  const columns = Array.from(
    paper.querySelectorAll('.force-column'),
    (column) =>
      Array.from(column.querySelectorAll('button'), (button) => ({
        lines: wrap(button.textContent, '600 19px system-ui, sans-serif', 323),
        suggested: button.dataset.suggested === 'true',
        selected: button.getAttribute('aria-pressed') === 'true',
      })),
  )
  const top = 172
  const chartHeight = Math.max(
    290,
    ...columns.map(
      (items) =>
        items.length *
        Math.max(92, ...items.map((item) => item.lines.length * 29 + 26)),
    ),
  )
  const blocks = []
  let y = top + chartHeight + 18
  function block(text, font, step, color = ink, inset = 34) {
    if (!text) return
    const lines = wrap(text, font, width - 2 * inset)
    blocks.push({ lines, font, step, color, x: inset, y: y + step / 2 })
    y += lines.length * step + 9
  }
  const label = (selector) => paper.querySelector(selector)?.textContent
  block(label('.force-rings'), sans, 24, ink)
  block(label('.force-limit'), pen(26), 30, blue)
  const box = y
  y += 16
  block(label('.force-question small'), '600 ' + sans, 23, blue, 52)
  block(label('.force-question strong'), pen(30), 34, ink, 52)
  block(label('.force-question div'), sans, 24, ink, 52)
  const boxHeight = y - box + 9
  y += 30
  block(label('.force-checks > strong'), pen(30), 34)
  for (const row of paper.querySelectorAll('.force-checks details')) {
    block('• ' + row.querySelector('summary').textContent, sans, 23, blue)
    if (row.open) block(row.querySelector('div').textContent, sans, 23, ink, 52)
  }
  const height = y + 18
  // Bound memory on unusually long plans without clipping their lower rows.
  const scale = Math.min(
    2,
    16000 / height,
    Math.sqrt(16000000 / (width * height)),
  )
  canvas.width = Math.ceil(width * scale)
  canvas.height = Math.ceil(height * scale)
  ctx.scale(scale, scale)
  ctx.fillStyle = '#fffcf1'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#515f7620'
  for (let row = 7; row < height; row += 15)
    for (let col = 7; col < width; col += 15) ctx.fillRect(col, row, 1.2, 1.2)
  function text(value, x, at, font, color = ink, align = 'left') {
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillText(value, x, at)
  }
  ctx.fillStyle = '#a8c7f58c'
  ctx.fillRect(33, 51, 130, 13)
  text(label('.force-heading'), 34, 41, pen(44))
  text(label('.force-caption'), 34, 88, pen(27), blue)
  for (const [index, item] of paper
    .querySelectorAll('.force-key span')
    .entries()) {
    const x = 713 + index * 193
    ctx.beginPath()
    ctx.arc(x, 44, 6, 0, 2 * Math.PI)
    ctx.strokeStyle = index ? orange : green
    ctx.lineWidth = 4
    ctx.stroke()
    text(item.textContent, x + 15, 44, '15px system-ui, sans-serif')
  }
  const legends = paper.querySelectorAll('.force-legend span')
  text(legends[0].textContent, 34, 140, pen(28))
  text(legends[1].textContent, width - 34, 140, pen(28), ink, 'right')
  const lines = paper.querySelectorAll('.force-lines span')
  for (const [i, line] of lines.entries()) {
    const x = 300 + i * 185
    const selected = line.classList.contains('selected')
    ctx.strokeStyle = selected ? blue : ink
    ctx.lineWidth = selected ? 3 : 2
    ctx.setLineDash(line.classList.contains('suggested') ? [6, 6] : [])
    ctx.beginPath()
    ctx.moveTo(x, 140)
    ctx.lineTo(x + 32, 140)
    ctx.stroke()
    text(line.textContent, x + 40, 140, sans, ctx.strokeStyle)
  }
  const middle = top + chartHeight / 2
  for (const ring of paper.querySelectorAll('.force-hub circle')) {
    ctx.beginPath()
    ctx.arc(
      width / 2,
      middle,
      Number(ring.getAttribute('r')) * 2.65,
      0,
      2 * Math.PI,
    )
    ctx.setLineDash([8, 1.8])
    ctx.lineWidth = 42
    ctx.strokeStyle = ring.classList.contains('expected') ? green : orange
    ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.lineJoin = ctx.lineCap = 'round'
  const figure = new Path2D(
    paper.querySelector('.force-column path').getAttribute('d'),
  )
  for (const [side, items] of columns.entries()) {
    const dir = side ? -1 : 1
    const x = width / 2 - dir * 148
    for (const [i, item] of items.entries()) {
      const at = top + (chartHeight * (i + 0.5)) / items.length
      const color = item.selected ? blue : ink
      ctx.strokeStyle = color
      ctx.lineWidth = item.selected ? 3 : 1.6
      ctx.beginPath()
      ctx.moveTo(width / 2, middle)
      ctx.quadraticCurveTo((width / 2 + x) / 2, (middle + at) / 2 + 3, x, at)
      ctx.setLineDash(item.suggested ? [6, 6] : [])
      ctx.stroke()
      ctx.setLineDash([])
      ctx.save()
      ctx.translate(x, at)
      ctx.scale(1.55 * dir, 1.55)
      ctx.translate(-35, -24)
      ctx.lineWidth = 2.6
      ctx.stroke(figure)
      ctx.restore()
      item.lines.forEach((line, j) =>
        text(
          line,
          x - dir * 61,
          at + (j - (item.lines.length - 1) / 2) * 29,
          '600 19px system-ui, sans-serif',
          color,
          side ? 'left' : 'right',
        ),
      )
    }
  }
  ctx.strokeStyle = blue
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(32, box, width - 64, boxHeight, [14, 4, 16, 6])
  ctx.stroke()
  for (const b of blocks)
    b.lines.forEach((line, i) =>
      text(line, b.x, b.y + i * b.step, b.font, b.color),
    )
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image unavailable'))),
      'image/png',
    ),
  )
}

export function imageButton(paper) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'force-copy'
  button.textContent = 'Copy image'
  button.setAttribute('aria-live', 'polite')
  let reset
  button.onclick = async () => {
    clearTimeout(reset)
    button.disabled = true
    button.textContent = 'Preparing…'
    try {
      const png = diagramPng(paper.cloneNode(true))
      try {
        // Start the clipboard write during the click, before awaiting font load.
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': png }),
        ])
        button.textContent = 'Image copied ✓'
      } catch {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(await png)
        link.download = 'dashboard-plan.png'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
        button.textContent = 'PNG downloaded'
      }
    } catch {
      button.textContent = 'Could not copy. Retry'
    } finally {
      button.disabled = false
      reset = setTimeout(() => {
        button.textContent = 'Copy image'
      }, 3000)
    }
  }
  return button
}
