const sizeUnits = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
const sizeFormatter = new Intl.NumberFormat('en', { maximumFractionDigits: 1 })

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`

  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), sizeUnits.length - 1)
  return `${sizeFormatter.format(bytes / 1024 ** unit)} ${sizeUnits[unit]}`
}
