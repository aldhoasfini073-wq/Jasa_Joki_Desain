function readTaggedValue(brief, name) {
  const prefix = `[${name}: `;
  const line = String(brief || '').split('\n').find((item) => item.startsWith(prefix));
  return line ? line.slice(prefix.length, line.lastIndexOf(']')) : '';
}

export function getClientDesignInfo(brief) {
  const text = String(brief || '');
  const fileUrl = readTaggedValue(text, 'FILE_DESAIN_CLIENT');
  const link = readTaggedValue(text, 'LINK_DESAIN_CLIENT');
  return {
    isPrintOnly: text.includes('[MODE: PRINT_ONLY / DESAIN_CLIENT]'),
    fileUrl,
    link,
    isImage: /\.(?:png|jpe?g|webp)$/i.test(fileUrl),
  };
}

export function getOrderDeliverableInfo(brief) {
  const fileUrl = readTaggedValue(brief, 'FILE_HASIL_DESAIN');
  const encodedLink = readTaggedValue(brief, 'LINK_HASIL_DESAIN');
  let link = '';
  try {
    link = encodedLink ? decodeURIComponent(encodedLink) : '';
  } catch {
    link = '';
  }
  return {
    fileUrl,
    link,
    isImage: /\.(?:png|jpe?g|webp)$/i.test(fileUrl),
  };
}
