export function sinBarrasFinales(value) {
  let end = value.length
  while (end > 0 && value.charCodeAt(end - 1) === 47) end -= 1
  return value.slice(0, end)
}

const apiUrl = sinBarrasFinales(import.meta.env.VITE_API_URL ?? '/api')

export const env = {
  apiUrl,
}
