const paths = {
  shield: 'M12 3 5 6v5c0 4.4 2.9 7.6 7 9 4.1-1.4 7-4.6 7-9V6l-7-3Z M9 11.5l2 2 4-4',
  user: 'M20 21a8 8 0 0 0-16 0 M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  mail: 'M4 5h16v14H4z M4 7l8 6 8-6',
  lock: 'M6 11h12v9H6z M9 11V8a3 3 0 0 1 6 0v3',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  'eye-off': 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M3 3l18 18',
  menu: 'M4 7h16 M4 12h16 M4 17h16',
  close: 'M6 6l12 12 M18 6 6 18',
  logout: 'M10 5H5v14h5 M14 8l4 4-4 4 M8 12h10',
  'arrow-right': 'M5 12h14 M13 6l6 6-6 6',
  check: 'M5 12l4 4L19 6',
  alert: 'M12 4l9 16H3L12 4Z M12 9v4 M12 17h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7v5l3 2',
  clipboard: 'M9 4h6v3H9z M7 5H5v16h14V5h-2 M9 12h6 M9 16h4',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z M21 21l-4.3-4.3',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4v-.2a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8',
  box: 'M12 3l9 5-9 5-9-5 9-5Z M3 8v8l9 5 9-5V8 M12 13v9',
  certificate: 'M6 3h12v12H6z M9 7h6 M9 11h4 M9 15v6l3-2 3 2v-6',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z',
  home: 'M3 11l9-8 9 8 M5 10v11h14V10',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 11v5 M12 8h.01',
  'arrow-left': 'M19 12H5 M11 6l-6 6 6 6',
  'chevron-down': 'M6 9l6 6 6-6',
  'chevron-left': 'M15 18l-6-6 6-6',
  'chevron-right': 'M9 18l6-6-6-6',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  plus: 'M12 5v14 M5 12h14',
  edit: 'M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z',
  trash: 'M3 6h18 M8 6V4h8v2 M6 6l1 15h10l1-15 M10 11v6 M14 11v6',
  download: 'M12 3v12 M7 10l5 5 5-5 M5 21h14',
  'external-link': 'M14 3h7v7 M10 14 21 3 M21 14v7H3V3h7',
  save: 'M5 3h14v18H5z M8 3v6h8V3 M8 21v-7h8v7',
  send: 'M22 2 11 13 M22 2l-7 20-4-9-9-4 20-7Z',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A8.5 8.5 0 1 1 11.2 3 6.7 6.7 0 0 0 21 12.8Z',
  'wifi-off': 'M3 3l18 18 M8.5 8.5A10.5 10.5 0 0 1 21 9 M3 9a15 15 0 0 1 4.2-2.3 M6 12.5a10 10 0 0 1 3.2-1.3 M9 16a5 5 0 0 1 6 0 M12 20h.01',
  'layout-dashboard': 'M3 3h7v9H3z M14 3h7v5h-7z M14 12h7v9h-7z M3 16h7v5H3z',
  'clipboard-list': 'M9 4h6v3H9z M7 5H5v16h14V5h-2 M9 12h6 M9 16h6',
  'file-plus': 'M6 3h8l4 4v14H6z M14 3v4h4 M12 11v6 M9 14h6',
  'file-pen': 'M6 3h8l4 4v14H6z M14 3v4h4 M9 17l-1 3 3-1 5-5-2-2-5 5Z',
  award: 'M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z M9 14l-2 7 5-3 5 3-2-7',
  'user-round': 'M20 21a8 8 0 0 0-16 0 M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  'package-search': 'M12 3l9 5-9 5-9-5 9-5Z M3 8v8l9 5 9-5V8 M12 13v9 M16 17l3 3 M19 17a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  'clipboard-check': 'M9 4h6v3H9z M7 5H5v16h14V5h-2 M9 13l2 2 4-4',
  'shield-check': 'M12 3 5 6v5c0 4.4 2.9 7.6 7 9 4.1-1.4 7-4.6 7-9V6l-7-3Z M9 11.5l2 2 4-4',
  'badge-check': 'M12 3l2.1 2.1 2.9-.4.8 2.8 2.8.8-.4 2.9L22 14l-2.1 2.1.4 2.9-2.8.8-.8 2.8-2.9-.4L12 21l-2.1-2.1-2.9.4-.8-2.8-2.8-.8.4-2.9L2 14l2.1-2.1-.4-2.9 2.8-.8.8-2.8 2.9.4L12 3Z M9 12l2 2 4-4',
  'folder-check': 'M3 6h7l2 2h9v12H3z M9 14l2 2 4-4',
  tags: 'M3 3h8l9 9-8 8-9-9V3Z M7 7h.01 M12 12l4 4',
  layers: 'M12 3l9 5-9 5-9-5 9-5Z M3 12l9 5 9-5 M3 16l9 5 9-5',
  'search-check': 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z M21 21l-4.3-4.3 M8 11l2 2 4-4',
  'log-out': 'M10 5H5v14h5 M14 8l4 4-4 4 M8 12h10',
}

export function Icon({ name, size = 20, className = '' }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
      width={size}
    >
      <path d={paths[name] ?? paths.info} />
    </svg>
  )
}
