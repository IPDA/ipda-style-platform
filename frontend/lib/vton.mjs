import {Client, handle_file} from '@gradio/client';

const MAX_RESULT_BYTES = 12 * 1024 * 1024;
function abortError() {
  return new DOMException('가상 착용 요청이 취소되었습니다.', 'AbortError');
}
function trustedResultUrl(value) {
  const url = new URL(value);
  const trustedHost = url.hostname.endsWith('.hf.space') || url.hostname.endsWith('.huggingface.co') || url.hostname === 'huggingface.co';
  if (url.protocol !== 'https:' || !trustedHost || url.username || url.password || (url.port && url.port !== '443')) {
    throw new Error('지원하지 않는 결과 파일 주소입니다.');
  }
  return url;
}
async function downloadResult(value, signal) {
  let url = trustedResultUrl(value);
  const downloadSignal = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
  let response;
  for (let redirects = 0; redirects <= 3; redirects++) {
    downloadSignal.throwIfAborted();
    response = await fetch(url, {signal: downloadSignal, redirect: 'manual'});
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location || redirects === 3) throw new Error('결과 파일의 이동 주소를 확인하지 못했습니다.');
      url = trustedResultUrl(new URL(location, url));
      continue;
    }
    break;
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('결과 다운로드 실패 (' + response.status + ')');
  }
  const mime = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime)) {
    await response.body?.cancel();
    throw new Error('지원하지 않는 결과 형식입니다.');
  }
  if (Number(response.headers.get('content-length')) > MAX_RESULT_BYTES) {
    await response.body?.cancel();
    throw new Error('결과 이미지가 너무 큽니다.');
  }
  if (!response.body) throw new Error('결과 이미지가 비어 있습니다.');
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  let finished = false;
  try {
    while (true) {
      downloadSignal.throwIfAborted();
      const {done, value: chunk} = await reader.read();
      if (done) { finished = true; break; }
      length += chunk.byteLength;
      if (length > MAX_RESULT_BYTES) throw new Error('결과 이미지가 너무 큽니다.');
      chunks.push(Buffer.from(chunk));
    }
    if (!length) throw new Error('결과 이미지가 비어 있습니다.');
    return {bytes: Buffer.concat(chunks, length), mime};
  } finally {
    if (!finished) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function generateTryOn(person, garment, {timeoutMs = 160000, space = 'levihsu/OOTDiffusion', signal} = {}) {
  const started = Date.now();
  const controller = new AbortController();
  let client;
  let submission;
  let timer;
  let rejectAborted;
  const aborted = new Promise((_, reject) => { rejectAborted = reject; });
  // Remote cancellation is best-effort; stopping a GPU job immediately is not guaranteed.
  const stopRemote = () => {
    try { Promise.resolve(submission?.cancel()).catch(() => {}); } catch {}
    try { submission?.close_stream?.(); } catch {}
    try { client?.close(); } catch {}
  };
  const onAbort = () => {
    rejectAborted(controller.signal.reason || abortError());
    stopRemote();
  };
  const onExternalAbort = () => controller.abort(abortError());
  controller.signal.addEventListener('abort', onAbort, {once: true});
  signal?.addEventListener('abort', onExternalAbort, {once: true});
  if (signal?.aborted) onExternalAbort();
  const duration = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 160000;
  timer = setTimeout(() => {
    const error = new Error('공개 모델 응답 시간이 초과되었습니다. 잠시 후 다시 시도하거나 공식 데모에서 결과를 가져오세요.');
    error.code = 'VTON_TIMEOUT';
    controller.abort(error);
  }, duration);
  const operation = (async () => {
    try {
      controller.signal.throwIfAborted();
      client = await Client.connect(space, {
        ...(process.env.HF_TOKEN ? {token: process.env.HF_TOKEN} : {}),
        events: ['data', 'status'],
        record_history: false,
      });
      // connect has no AbortSignal API: a late connection must not submit cancelled inputs.
      controller.signal.throwIfAborted();
      submission = client.submit('/process_hd', [handle_file(person), handle_file(garment), 1, 20, 2, 42]);
      controller.signal.throwIfAborted();
      for await (const event of submission) {
        controller.signal.throwIfAborted();
        if (event.type === 'status' && event.stage === 'error') throw new Error(event.message || '모델 처리 실패');
        if (event.type === 'data') {
          const value = event.data?.[0]?.[0];
          const file = value?.image || value;
          const url = typeof file === 'string' ? file : file?.url;
          if (!url || typeof url !== 'string') throw new Error('모델이 유효한 결과 파일을 반환하지 않았습니다.');
          const result = await downloadResult(url, controller.signal);
          controller.signal.throwIfAborted();
          return {...result, elapsedMs: Date.now() - started, space, endpoint: '/process_hd', sizeConditioned: false};
        }
      }
      controller.signal.throwIfAborted();
      throw new Error('생성 결과를 받지 못했습니다.');
    } finally {
      // Also closes a connection that arrives after the caller's promise was cancelled.
      try { client?.close(); } catch {}
    }
  })();
  try {
    return await Promise.race([operation, aborted]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
    controller.signal.removeEventListener('abort', onAbort);
    try { client?.close(); } catch {}
  }
}
