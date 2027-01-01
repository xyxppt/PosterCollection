interface NDEFRecordLike {
  recordType: string;
  mediaType?: string;
  data?: DataView;
}

interface NDEFReadingEventLike extends Event {
  message: {
    records: NDEFRecordLike[];
  };
}

interface NDEFReaderLike {
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
  write: (
    message: { records: Array<{ recordType: string; data: string }> },
    options?: { overwrite?: boolean; signal?: AbortSignal },
  ) => Promise<void>;
  addEventListener: (
    type: 'reading' | 'readingerror',
    listener: (event: Event) => void,
    options?: { once?: boolean; signal?: AbortSignal },
  ) => void;
}

declare global {
  interface Window {
    NDEFReader?: new () => NDEFReaderLike;
  }
}

export function isWebNfcSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.NDEFReader === 'function';
}

export interface NfcTagInspection {
  hasExistingContent: boolean;
  preview: string;
}

function decodeRecordPreview(record: NDEFRecordLike): string {
  if (!record.data) return '';
  try {
    const decoder = new TextDecoder();
    if (record.recordType === 'url' || record.recordType === 'text') {
      const text = decoder.decode(record.data).trim();
      return text.length > 60 ? `${text.slice(0, 60)}…` : text;
    }
    if (record.recordType === 'empty') {
      return '';
    }
    return `（${record.recordType} 紀錄）`;
  } catch {
    return '（既有資料）';
  }
}

export function mapNfcErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name?: string }).name);
    if (name === 'AbortError') return '已取消 NFC 操作';
    if (name === 'NotAllowedError') return 'NFC 權限遭拒，請在瀏覽器設定允許使用 NFC。';
    if (name === 'NotSupportedError') return '此裝置或標籤不支援寫入 Web NFC。';
    if (name === 'NetworkError') return 'NFC 傳輸中斷，請將手機穩定貼近標籤再試一次。';
    if (name === 'InvalidStateError') return '目前有另一個 NFC 操作進行中，請稍候再試。';
  }
  return '寫入 NFC 標籤失敗，請確認手機已開啟 NFC 功能並穩定貼近標籤。';
}

export async function writeUrlRecord(
  url: string,
  signal: AbortSignal,
): Promise<void> {
  if (!isWebNfcSupported() || !window.NDEFReader) {
    throw new Error('此裝置或瀏覽器不支援 Web NFC。');
  }
  const ndef = new window.NDEFReader();
  // Never call makeReadOnly() so tags remain rewritable.
  await ndef.write(
    { records: [{ recordType: 'url', data: url }] },
    { overwrite: true, signal },
  );
}

export async function scanBeforeWriteUrl(
  url: string,
  signal: AbortSignal,
  onExistingContent: (info: NfcTagInspection) => void,
): Promise<'written' | 'needs_confirm'> {
  if (!isWebNfcSupported() || !window.NDEFReader) {
    throw new Error('此裝置或瀏覽器不支援 Web NFC。');
  }

  const ndef = new window.NDEFReader();

  return new Promise<'written' | 'needs_confirm'>((resolve, reject) => {
    let settled = false;

    const finishResolve = (val: 'written' | 'needs_confirm') => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    signal.addEventListener(
      'abort',
      () => {
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        finishReject(abortErr);
      },
      { once: true },
    );

    ndef.addEventListener(
      'readingerror',
      () => {
        finishReject(new Error('無法讀取此 NFC 標籤，請確認標籤支援 NDEF 格式並穩定貼近手機。'));
      },
      { once: true, signal },
    );

    ndef.addEventListener(
      'reading',
      async (rawEvent) => {
        const event = rawEvent as NDEFReadingEventLike;
        const records = event.message?.records ?? [];
        const nonEmpty = records.filter((r) => r.recordType !== 'empty');

        if (nonEmpty.length > 0) {
          const preview = decodeRecordPreview(nonEmpty[0]);
          onExistingContent({ hasExistingContent: true, preview });
          finishResolve('needs_confirm');
          return;
        }

        // Tag is empty: write URL immediately without locking it
        try {
          await ndef.write(
            { records: [{ recordType: 'url', data: url }] },
            { overwrite: true, signal },
          );
          finishResolve('written');
        } catch (writeErr) {
          finishReject(writeErr);
        }
      },
      { once: true, signal },
    );

    ndef.scan({ signal }).catch(finishReject);
  });
}
