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
