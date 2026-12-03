function readTaggedValue(brief, name) {
  const prefix = `[${name}: `;
  const line = String(brief || '').split('\n').find((item) => item.startsWith(prefix));
  return line ? line.slice(prefix.length, line.lastIndexOf(']')) : '';
}

function decodeValue(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function getDesignReferenceInfo(brief) {
  const text = String(brief || '');
  const match = text.match(/\[REFERENSI_DESAIN_CLIENT\]\r?\n([\s\S]*?)\r?\n\[\/REFERENSI_DESAIN_CLIENT\]/);
  const files = [];
  let link = '';
  let context = '';

  for (const line of (match?.[1] || '').split(/\r?\n/)) {
    if (line.startsWith('FILE: ')) {
      const payload = line.slice('FILE: '.length);
      const divider = payload.indexOf(' | ');
      const url = divider === -1 ? payload : payload.slice(0, divider);
      if (!url.startsWith('/uploads/design-references/')) continue;
      const name = divider === -1 ? url.split('/').pop() : decodeValue(payload.slice(divider + 3));
      files.push({ url, name, isImage: /\.(?:png|jpe?g|webp)$/i.test(name) });
    } else if (line.startsWith('LINK: ')) {
      const candidate = decodeValue(line.slice('LINK: '.length));
      try {
        const parsed = new URL(candidate);
        if (['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password) link = parsed.href;
      } catch {
        link = '';
      }
    } else if (line.startsWith('CATATAN: ')) {
      context = decodeValue(line.slice('CATATAN: '.length));
    }
  }

  return { files, link, context, hasReferences: Boolean(files.length || link || context) };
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
